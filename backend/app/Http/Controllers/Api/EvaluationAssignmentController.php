<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\AssignEvaluatorsRequest;
use App\Http\Requests\SubmitEvaluationRequest;
use App\Http\Requests\UpdateEvaluationRequest;
use App\Http\Resources\EvaluationAssignmentResource;
use App\Http\Resources\EvaluationResource;
use App\Models\Evaluation;
use App\Models\EvaluationCriterion;
use App\Models\EvaluationRubric;
use App\Models\Proposal;
use App\Models\ProposalRevision;
use App\Models\ProposalRevisionEvaluator;
use App\Services\CoordinatorScopeService;
use App\Services\EvaluationAssignmentService;
use App\Services\EvaluationScoringService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class EvaluationAssignmentController extends Controller
{
    public function assign(
        AssignEvaluatorsRequest $request,
        Proposal $proposal,
        ProposalRevision $revision,
        EvaluationAssignmentService $assignmentService
    ): JsonResponse {
        abort_unless($revision->proposal_id === $proposal->id, 404);

        $assignments = $assignmentService->assign(
            $request->user(),
            $proposal,
            $revision,
            $request->validated('evaluator_ids')
        );

        return EvaluationAssignmentResource::collection($assignments)
            ->response()
            ->setStatusCode(201);
    }

    public function indexForCoordinator(
        Proposal $proposal,
        ProposalRevision $revision,
        CoordinatorScopeService $scope
    ): JsonResponse {
        abort_unless($revision->proposal_id === $proposal->id, 404);
        abort_unless($scope->allows(request()->user(), $proposal), 403);

        $assignments = ProposalRevisionEvaluator::query()
            ->with(['revision.proposal.researcher', 'evaluator'])
            ->where('proposal_revision_id', $revision->id)
            ->orderBy('assigned_at')
            ->orderBy('id')
            ->get();

        return EvaluationAssignmentResource::collection($assignments)
            ->response();
    }

    public function index(Request $request): JsonResponse
    {
        $assignments = ProposalRevisionEvaluator::query()
            ->with(['revision.proposal.researcher', 'evaluator'])
            ->where('evaluator_id', $request->user()->id)
            ->orderByDesc('assigned_at')
            ->paginate(25);

        return EvaluationAssignmentResource::collection($assignments)
            ->response();
    }

    public function show(
        Request $request,
        ProposalRevisionEvaluator $assignment
    ): EvaluationAssignmentResource {
        $assignment = $this->evaluatorAssignment($request, $assignment);

        return new EvaluationAssignmentResource(
            $assignment->load(['revision.proposal.researcher', 'evaluator'])
        );
    }

    public function showEvaluation(
        Request $request,
        ProposalRevisionEvaluator $assignment
    ): JsonResponse {
        $assignment = $this->evaluatorAssignment($request, $assignment);
        $this->ensureCurrentAssignedRevision($assignment);

        $evaluation = $assignment->evaluation()
            ->with(['rubric.criteria', 'responses.criterion'])
            ->first();

        return response()->json([
            'data' => $evaluation
                ? new EvaluationResource($evaluation)
                : null,
        ]);
    }

    public function updateEvaluation(
        UpdateEvaluationRequest $request,
        ProposalRevisionEvaluator $assignment,
        EvaluationScoringService $scoringService
    ): JsonResponse {
        $assignment = $this->evaluatorAssignment($request, $assignment);
        $this->ensureCurrentAssignedRevision($assignment);

        $evaluation = DB::transaction(function () use (
            $request,
            $assignment,
            $scoringService
        ) {
            $assignment = ProposalRevisionEvaluator::query()
                ->whereKey($assignment->id)
                ->lockForUpdate()
                ->with('revision.proposal')
                ->firstOrFail();
            $this->ensureCurrentAssignedRevision($assignment);

            if ($assignment->status !== 'assigned') {
                throw ValidationException::withMessages([
                    'assignment' => 'La asignación no está disponible para edición.',
                ]);
            }

            $evaluation = $assignment->evaluation()
                ->lockForUpdate()
                ->first();

            if ($evaluation?->isSubmitted()) {
                throw ValidationException::withMessages([
                    'evaluation' => 'Una evaluación enviada es inmutable.',
                ]);
            }

            $rubric = $evaluation
                ? $evaluation->rubric
                : EvaluationRubric::query()
                    ->where('is_active', true)
                    ->with('criteria')
                    ->first();

            if (! $rubric) {
                abort(503, 'No hay una rúbrica activa configurada.');
            }

            if (! $evaluation) {
                $evaluation = Evaluation::create([
                    'assignment_id' => $assignment->id,
                    'rubric_id' => $rubric->id,
                    'status' => Evaluation::STATUS_DRAFT,
                ]);
            }

            $validated = $request->validated();
            if (array_key_exists('responses', $validated)) {
                $criterionIds = $rubric->criteria->pluck('id')->all();
                foreach ($validated['responses'] as $response) {
                    if (! in_array($response['criterion_id'], $criterionIds, true)) {
                        throw ValidationException::withMessages([
                            'responses' => 'Las respuestas deben pertenecer a la versión de rúbrica asignada.',
                        ]);
                    }

                    EvaluationCriterion::query()
                        ->whereKey($response['criterion_id'])
                        ->firstOrFail();
                    $evaluation->responses()->updateOrCreate(
                        ['criterion_id' => $response['criterion_id']],
                        [
                            'score' => $response['score'],
                            'observations' => $response['observations'] ?? null,
                        ]
                    );
                }

                $submittedCriterionIds = collect($validated['responses'])
                    ->pluck('criterion_id')
                    ->all();
                $evaluation->responses()
                    ->whereNotIn('criterion_id', $submittedCriterionIds)
                    ->delete();
            }

            $evaluation->fill(collect($validated)->only([
                'verdict',
                'verdict_justification',
                'general_comments',
            ])->all());

            $evaluation->load('responses');
            $calculation = $this->calculateIfComplete(
                $rubric,
                $evaluation,
                $scoringService
            );

            if ($calculation) {
                $evaluation->calculated_score = $calculation['calculated_score'];
                $evaluation->suggested_verdict = $calculation['suggested_verdict'];
                $this->validateVerdictJustification($evaluation);
            } else {
                $evaluation->calculated_score = null;
                $evaluation->suggested_verdict = null;
            }

            $evaluation->save();

            return $evaluation->load(['rubric.criteria', 'responses.criterion']);
        });

        return response()->json([
            'data' => new EvaluationResource($evaluation),
        ]);
    }

    public function submitEvaluation(
        SubmitEvaluationRequest $request,
        ProposalRevisionEvaluator $assignment,
        EvaluationScoringService $scoringService
    ): JsonResponse {
        $assignment = $this->evaluatorAssignment($request, $assignment);

        $evaluation = DB::transaction(function () use (
            $request,
            $assignment,
            $scoringService
        ) {
            $assignment = ProposalRevisionEvaluator::query()
                ->whereKey($assignment->id)
                ->lockForUpdate()
                ->with('revision.proposal')
                ->firstOrFail();
            $this->ensureCurrentAssignedRevision($assignment);

            if ($assignment->status !== 'assigned') {
                throw ValidationException::withMessages([
                    'assignment' => 'La asignación no está disponible para envío.',
                ]);
            }

            $evaluation = $assignment->evaluation()
                ->lockForUpdate()
                ->with(['rubric.criteria', 'responses'])
                ->firstOrFail();

            if ($evaluation->isSubmitted()) {
                throw ValidationException::withMessages([
                    'evaluation' => 'La evaluación ya fue enviada y es inmutable.',
                ]);
            }

            $calculation = $scoringService->calculate(
                $evaluation->rubric,
                $evaluation->responses->map(fn ($response) => [
                    'criterion_id' => $response->criterion_id,
                    'score' => $response->score,
                    'observations' => $response->observations,
                ])->all()
            );

            $evaluation->fill($request->validated());
            $evaluation->calculated_score = $calculation['calculated_score'];
            $evaluation->suggested_verdict = $calculation['suggested_verdict'];
            $this->validateVerdictJustification($evaluation);
            $evaluation->status = Evaluation::STATUS_SUBMITTED;
            $evaluation->submitted_at = now();
            $evaluation->save();

            $assignment->update([
                'status' => 'completed',
                'completed_at' => now(),
            ]);

            return $evaluation->load(['rubric.criteria', 'responses.criterion']);
        });

        return response()->json([
            'data' => new EvaluationResource($evaluation),
        ]);
    }

    public function cancel(
        Request $request,
        ProposalRevisionEvaluator $assignment,
        EvaluationAssignmentService $assignmentService
    ): JsonResponse {
        $validated = $request->validate([
            'cancellation_reason' => ['nullable', 'string', 'max:500'],
        ]);

        $assignment = $assignmentService->cancel(
            $request->user(),
            $assignment,
            $validated['cancellation_reason'] ?? null
        );

        return response()->json([
            'data' => new EvaluationAssignmentResource(
                $assignment->load(['revision.proposal.researcher', 'evaluator'])
            ),
        ]);
    }

    private function evaluatorAssignment(
        Request $request,
        ProposalRevisionEvaluator $assignment
    ): ProposalRevisionEvaluator {
        return ProposalRevisionEvaluator::query()
            ->whereKey($assignment->id)
            ->where('evaluator_id', $request->user()->id)
            ->firstOrFail();
    }

    private function ensureCurrentAssignedRevision(
        ProposalRevisionEvaluator $assignment
    ): void {
        $assignment->loadMissing('revision.proposal');

        abort_unless(
            $assignment->status !== 'cancelled'
                && $assignment->revision->status === ProposalRevision::STATUS_SUBMITTED
                && $assignment->revision->proposal->current_revision_id
                    === $assignment->proposal_revision_id,
            404
        );
    }

    private function calculateIfComplete(
        EvaluationRubric $rubric,
        Evaluation $evaluation,
        EvaluationScoringService $scoringService
    ): ?array {
        $criterionIds = $rubric->criteria->pluck('id')->all();
        $responseIds = $evaluation->responses->pluck('criterion_id')->all();

        if (
            count($responseIds) !== count($criterionIds)
            || array_diff($criterionIds, $responseIds) !== []
        ) {
            return null;
        }

        return $scoringService->calculate(
            $rubric,
            $evaluation->responses->map(fn ($response) => [
                'criterion_id' => $response->criterion_id,
                'score' => $response->score,
                'observations' => $response->observations,
            ])->all()
        );
    }

    private function validateVerdictJustification(Evaluation $evaluation): void
    {
        if (
            $evaluation->verdict
            && $evaluation->verdict !== $evaluation->suggested_verdict
            && trim((string) $evaluation->verdict_justification) === ''
        ) {
            throw ValidationException::withMessages([
                'verdict_justification' => 'Debe justificar un veredicto distinto al sugerido por la puntuación.',
            ]);
        }
    }
}
