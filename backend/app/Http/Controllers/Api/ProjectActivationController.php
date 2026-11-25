<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\ProjectResource;
use App\Models\Project;
use App\Models\Proposal;
use App\Services\CoordinatorScopeService;
use App\Services\ProjectActivationService;
use App\Services\ProposalActivationReadinessService;
use Illuminate\Http\JsonResponse;

class ProjectActivationController extends Controller
{
    public function readiness(
        Proposal $proposal,
        CoordinatorScopeService $scope,
        ProposalActivationReadinessService $readiness
    ): JsonResponse {
        abort_unless($scope->allows(request()->user(), $proposal), 403);

        $result = $readiness->readiness($proposal);

        return response()->json([
            'ready' => $result['ready'],
            'revision_id' => $result['revision_id'],
            'favorable_evaluation_count' => count($result['favorable_evaluator_ids']),
            'coordinator_decision' => $result['coordinator_decision'] ? [
                'decision' => $result['coordinator_decision']->decision,
                'decision_number' => $result['coordinator_decision']->decision_number,
                'decided_at' => $result['coordinator_decision']->decided_at?->toISOString(),
            ] : null,
            'already_activated' => Project::query()->where('proposal_id', $proposal->id)->exists(),
        ]);
    }

    public function activate(
        Proposal $proposal,
        ProjectActivationService $activation
    ): ProjectResource {
        return new ProjectResource(
            $activation->activate(request()->user(), $proposal)
        );
    }
}
