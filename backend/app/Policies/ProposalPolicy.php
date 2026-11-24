<?php

namespace App\Policies;

use App\Models\Proposal;
use App\Models\User;

class ProposalPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->hasAnyRole(['researcher', 'evaluator']);
    }

    public function view(User $user, Proposal $proposal): bool
    {
        if ($proposal->researcher_id === $user->id) {
            return $user->hasRole('researcher');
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
