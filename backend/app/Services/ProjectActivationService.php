<?php

namespace App\Services;

use App\Models\Project;
use App\Models\Proposal;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class ProjectActivationService
{
    public function __construct(
        private readonly CoordinatorScopeService $coordinatorScope,
        private readonly ProposalActivationReadinessService $readiness
    ) {}

    public function activate(User $coordinator, Proposal $proposal): Project
    {
        return DB::transaction(function () use ($coordinator, $proposal) {
            $proposal = Proposal::query()
                ->whereKey($proposal->id)
                ->lockForUpdate()
                ->firstOrFail();

            if (! $this->coordinatorScope->lockAllows($coordinator, $proposal)) {
                abort(403);
            }

            if (Project::query()->where('proposal_id', $proposal->id)->exists()) {
                abort(409, 'Esta propuesta ya tiene un proyecto activado.');
            }

            $readiness = $this->readiness->readiness($proposal);
            if (! $readiness['ready']) {
                throw ValidationException::withMessages([
                    'activation' => 'La propuesta no cumple los requisitos de activación BR-01.',
                ]);
            }

            if (! $proposal->institution_id || ! $proposal->current_revision_id) {
                throw ValidationException::withMessages([
                    'proposal' => 'La propuesta debe tener institución y revisión vigente.',
                ]);
            }

            return Project::create([
                'proposal_id' => $proposal->id,
                'source_revision_id' => $proposal->current_revision_id,
                'institution_id' => $proposal->institution_id,
                'activated_by' => $coordinator->id,
                'title' => $proposal->title,
                'description' => $proposal->description,
                'status' => Project::STATUS_ACTIVE,
                'activated_at' => now(),
            ])->load(['proposal.researcher', 'sourceRevision', 'institution', 'activatedBy']);
        }, attempts: 3);
    }
}
