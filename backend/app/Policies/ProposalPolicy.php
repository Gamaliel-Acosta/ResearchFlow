<?php

namespace App\Policies;

use App\Models\Proposal;
use App\Models\User;
use App\Services\CoordinatorScopeService;

class ProposalPolicy
{
    public function __construct(
        private readonly CoordinatorScopeService $coordinatorScope
    ) {}

    public function viewAny(User $user): bool
    {
        return $user->active
            && $user->hasAnyRole(['researcher', 'evaluator', 'coordinator']);
    }

    public function view(User $user, Proposal $proposal): bool
    {
        if ($proposal->researcher_id === $user->id) {
            return $user->active && $user->hasRole('researcher');
        }

        if ($user->hasRole('coordinator')) {
            if ($this->coordinatorScope->allows($user, $proposal)) {
                return true;
            }
        }

        if (! $user->hasRole('evaluator')) {
            return false;
        }

        if (! $proposal->current_revision_id) {
            return false;
        }

        return $proposal->currentRevision()
            ->whereHas('evaluators', function ($query) use ($user) {
                $query->whereKey($user->id);
            })
            ->exists();
    }

    public function create(User $user): bool
    {
        return $user->active && $user->hasRole('researcher');
    }

    public function update(User $user, Proposal $proposal): bool
    {
        return $user->active
            && $user->hasRole('researcher')
            && $proposal->researcher_id === $user->id;
    }

    public function submit(User $user, Proposal $proposal): bool
    {
        return $user->active
            && $user->hasRole('researcher')
            && $proposal->researcher_id === $user->id
            && $proposal->isDraft();
    }
}
