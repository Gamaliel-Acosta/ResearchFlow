<?php

namespace App\Policies;

use App\Models\ProposalRevision;
use App\Models\User;
use App\Services\CoordinatorScopeService;

class ProposalRevisionPolicy
{
    public function __construct(
        private readonly CoordinatorScopeService $coordinatorScope
    ) {}

    public function view(User $user, ProposalRevision $revision): bool
    {
        if (
            $revision->proposal->researcher_id === $user->id
            && $user->hasRole('researcher')
        ) {
            return true;
        }

        if ($user->hasRole('coordinator')) {
            if ($this->coordinatorScope->allows($user, $revision->proposal)) {
                return true;
            }
        }

        if (! $user->hasRole('evaluator')) {
            return false;
        }

        if ($revision->proposal->current_revision_id !== $revision->id) {
            return false;
        }

        return $revision->evaluators()
            ->whereKey($user->id)
            ->exists();
    }

    public function viewDocuments(User $user, ProposalRevision $revision): bool
    {
        return $user->active && $this->view($user, $revision);
    }

    public function create(User $user): bool
    {
        return $user->active && $user->hasRole('researcher');
    }

    public function submit(User $user, ProposalRevision $revision): bool
    {
        return $user->active
            && $user->hasRole('researcher')
            && $revision->proposal->researcher_id === $user->id
            && ! $revision->isSubmitted();
    }

    public function correct(User $user, ProposalRevision $revision): bool
    {
        return $user->active
            && $user->hasRole('researcher')
            && $revision->proposal->researcher_id === $user->id
            && $revision->isSubmitted();
    }
}
