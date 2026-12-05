<?php

namespace App\Services;

use App\Models\Proposal;
use App\Models\ProposalRevision;
use App\Models\ProposalRevisionEvaluator;
use App\Models\Role;
use App\Models\User;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class EvaluationAssignmentService
{
    public function __construct(
        private readonly CoordinatorScopeService $coordinatorScope
    ) {}

    public function assign(
        User $coordinator,
        Proposal $proposal,
        ProposalRevision $revision,
        array $evaluatorIds
    ): Collection {
        return DB::transaction(function () use (
            $coordinator,
            $proposal,
            $revision,
            $evaluatorIds
        ) {
            $proposal = Proposal::query()
                ->whereKey($proposal->id)
                ->lockForUpdate()
                ->firstOrFail();
            $revision = ProposalRevision::query()
                ->whereKey($revision->id)
                ->lockForUpdate()
                ->firstOrFail();

            if (! $this->coordinatorScope->lockAllows($coordinator, $proposal)) {
                abort(403);
            }
            if (
                $revision->proposal_id !== $proposal->id
                || $proposal->current_revision_id !== $revision->id
                || ! $revision->isSubmitted()
            ) {
                throw ValidationException::withMessages([
                    'revision' => 'Solo puede asignarse la revisión enviada y vigente.',
                ]);
            }

            $evaluators = User::query()
                ->whereIn('id', $evaluatorIds)
                ->with('roles')
                ->get()
                ->keyBy('id');

            foreach ($evaluatorIds as $evaluatorId) {
                $evaluator = $evaluators->get($evaluatorId);
                if (! $evaluator || ! $evaluator->active || ! $evaluator->hasRole(Role::EVALUATOR)) {
                    throw ValidationException::withMessages([
                        'evaluator_ids' => 'Cada evaluador debe ser un usuario activo con el rol evaluator.',
                    ]);
                }

                if (
                    ProposalRevisionEvaluator::query()
                        ->where('proposal_revision_id', $revision->id)
                        ->where('evaluator_id', $evaluatorId)
                        ->where('status', '!=', 'cancelled')
                        ->exists()
                ) {
                    throw ValidationException::withMessages([
                        'evaluator_ids' => 'Uno o más evaluadores ya fueron asignados a esta revisión.',
                    ]);
                }
            }

            $now = now();
            foreach ($evaluatorIds as $evaluatorId) {
                ProposalRevisionEvaluator::create([
                    'proposal_revision_id' => $revision->id,
                    'evaluator_id' => $evaluatorId,
                    'status' => 'assigned',
                    'assigned_by' => $coordinator->id,
                    'assigned_at' => $now,
                ]);
            }

            return ProposalRevisionEvaluator::query()
                ->with(['revision.proposal.researcher', 'evaluator'])
                ->where('proposal_revision_id', $revision->id)
                ->whereIn('evaluator_id', $evaluatorIds)
                ->get();
        });
    }

    public function cancel(
        User $coordinator,
        ProposalRevisionEvaluator $assignment,
        ?string $reason
    ): ProposalRevisionEvaluator {
        return DB::transaction(function () use ($coordinator, $assignment, $reason) {
            $assignment = ProposalRevisionEvaluator::query()
                ->whereKey($assignment->id)
                ->lockForUpdate()
                ->with('revision.proposal')
                ->firstOrFail();

            if (! $this->coordinatorScope->lockAllows(
                $coordinator,
                $assignment->revision->proposal
            )) {
                abort(403);
            }
            if (
                $assignment->status !== 'assigned'
                || $assignment->revision->proposal->current_revision_id
                    !== $assignment->proposal_revision_id
            ) {
                throw ValidationException::withMessages([
                    'assignment' => 'Solo una asignación vigente sin completar puede cancelarse.',
                ]);
            }

            $assignment->update([
                'status' => 'cancelled',
                'cancelled_by' => $coordinator->id,
                'cancelled_at' => now(),
                'cancellation_reason' => $reason,
            ]);

            return $assignment->refresh();
        });
    }
}
