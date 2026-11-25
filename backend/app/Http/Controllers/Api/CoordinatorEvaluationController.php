<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreCoordinatorDecisionRequest;
use App\Http\Resources\CoordinatorDecisionResource;
use App\Http\Resources\CoordinatorEvaluationResource;
use App\Http\Resources\EvaluationResource;
use App\Models\CoordinatorDecision;
use App\Models\Evaluation;
use App\Models\Proposal;
use App\Models\ProposalRevision;
use App\Services\CoordinatorScopeService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class CoordinatorEvaluationController extends Controller
{
    public function decisions(
        Proposal $proposal,
        ProposalRevision $revision,
        CoordinatorScopeService $scope
    ): JsonResponse {
        $this->authorizeRevision($proposal, $revision, $scope);

        $decisions = CoordinatorDecision::query()
            ->where('proposal_id', $proposal->id)
            ->where('revision_id', $revision->id)
            ->orderBy('decision_number')
            ->get();

        return CoordinatorDecisionResource::collection($decisions)->response();
    }

    public function evaluations(
        Proposal $proposal,
        ProposalRevision $revision,
        CoordinatorScopeService $scope
    ): JsonResponse {
        $this->authorizeRevision($proposal, $revision, $scope);

        $evaluations = Evaluation::query()
            ->where('status', Evaluation::STATUS_SUBMITTED)
            ->whereHas('assignment', function ($query) use ($revision) {
                $query->where('proposal_revision_id', $revision->id)
                    ->where('status', 'completed');
            })
            ->with(['rubric', 'responses.criterion', 'assignment'])
            ->get();

        return CoordinatorEvaluationResource::collection($evaluations)->response();
    }

    public function decide(
        StoreCoordinatorDecisionRequest $request,
        Proposal $proposal,
        ProposalRevision $revision,
        CoordinatorScopeService $scope
    ): JsonResponse {
        $this->authorizeRevision($proposal, $revision, $scope);

        $decision = DB::transaction(function () use (
            $request,
            $proposal,
            $revision,
            $scope
        ) {
            $lockedProposal = Proposal::query()
                ->whereKey($proposal->id)
                ->lockForUpdate()
                ->firstOrFail();
            $lockedRevision = ProposalRevision::query()
                ->whereKey($revision->id)
                ->lockForUpdate()
                ->firstOrFail();

            abort_unless(
                $scope->lockAllows($request->user(), $lockedProposal),
                403
            );

            if (
                $lockedRevision->proposal_id !== $lockedProposal->id
                || $lockedProposal->current_revision_id !== $lockedRevision->id
                || ! $lockedRevision->isSubmitted()
            ) {
                throw ValidationException::withMessages([
                    'revision' => 'La decisión debe corresponder a la revisión enviada vigente.',
                ]);
            }

            $decisionNumber = (int) CoordinatorDecision::query()
                ->where('proposal_id', $lockedProposal->id)
                ->where('revision_id', $lockedRevision->id)
                ->lockForUpdate()
                ->max('decision_number') + 1;

            return CoordinatorDecision::create([
                'proposal_id' => $lockedProposal->id,
                'revision_id' => $lockedRevision->id,
                'coordinator_id' => $request->user()->id,
                'decision_number' => $decisionNumber,
                'decision' => $request->validated('decision'),
                'observations' => $request->validated('observations'),
                'decided_at' => now(),
            ]);
        });

        return (new CoordinatorDecisionResource($decision))
            ->response()
            ->setStatusCode(201);
    }

    public function feedback(
        Request $request,
        Proposal $proposal
    ): JsonResponse {
        abort_unless(
            $request->user()->active
                && $request->user()->hasRole('researcher')
                && $proposal->researcher_id === $request->user()->id,
            403
        );

        $revision = $proposal->currentRevision;
        abort_unless(
            $revision
                && $revision->isSubmitted()
                && $proposal->coordinatorDecisions()
                    ->where('revision_id', $revision->id)
                    ->exists(),
            403,
            'La retroalimentación estará disponible después de la decisión del coordinador.'
        );

        $decision = $proposal->coordinatorDecisions()
            ->where('revision_id', $revision->id)
            ->latest('decision_number')
            ->firstOrFail();

        $evaluations = Evaluation::query()
            ->where('status', Evaluation::STATUS_SUBMITTED)
            ->whereHas('assignment', function ($query) use ($revision) {
                $query->where('proposal_revision_id', $revision->id)
                    ->where('status', 'completed');
            })
            ->with(['rubric', 'responses.criterion'])
            ->get();

        return response()->json([
            'data' => [
                'proposal_id' => $proposal->id,
                'revision_id' => $revision->id,
                'decision' => new CoordinatorDecisionResource($decision),
                'evaluations' => EvaluationResource::collection($evaluations),
            ],
        ]);
    }

    private function authorizeRevision(
        Proposal $proposal,
        ProposalRevision $revision,
        CoordinatorScopeService $scope
    ): void {
        abort_unless($revision->proposal_id === $proposal->id, 404);
        abort_unless($scope->allows(request()->user(), $proposal), 403);
    }
}
