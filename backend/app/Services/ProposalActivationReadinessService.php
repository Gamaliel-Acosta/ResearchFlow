<?php

namespace App\Services;

use App\Models\CoordinatorDecision;
use App\Models\Evaluation;
use App\Models\Proposal;

class ProposalActivationReadinessService
{
    public function readiness(Proposal $proposal): array
    {
        $revisionId = $proposal->current_revision_id;
        $revision = $proposal->currentRevision;
        if (
            ! $revisionId
            || ! $revision
            || ! $revision->isSubmitted()
            || $proposal->status !== Proposal::STATUS_SUBMITTED
        ) {
            return [
                'ready' => false,
                'revision_id' => null,
                'favorable_evaluator_ids' => [],
                'coordinator_decision' => null,
            ];
        }

        $favorableEvaluatorIds = Evaluation::query()
            ->where('status', Evaluation::STATUS_SUBMITTED)
            ->where('verdict', 'favorable')
            ->whereHas('assignment', function ($query) use ($revisionId) {
                $query->where('proposal_revision_id', $revisionId)
                    ->where('status', 'completed');
            })
            ->with('assignment')
            ->get()
            ->pluck('assignment.evaluator_id')
            ->filter()
            ->unique()
            ->values();

        $decision = CoordinatorDecision::query()
            ->where('proposal_id', $proposal->id)
            ->where('revision_id', $revisionId)
            ->latest('decision_number')
            ->first();

        return [
            'ready' => $favorableEvaluatorIds->count() >= 2
                && $decision?->decision === 'favorable',
            'revision_id' => $revisionId,
            'favorable_evaluator_ids' => $favorableEvaluatorIds->all(),
            'coordinator_decision' => $decision,
        ];
    }

    public function isReady(Proposal $proposal): bool
    {
        return $this->readiness($proposal)['ready'];
    }
}
