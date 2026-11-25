<?php

namespace App\Services;

use App\Models\CoordinatorInstitution;
use App\Models\Institution;
use App\Models\Proposal;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;

class CoordinatorScopeService
{
    public function allows(User $coordinator, Proposal $proposal): bool
    {
        if (
            ! $coordinator->active
            || ! $coordinator->hasRole('coordinator')
            || ! $proposal->institution_id
        ) {
            return false;
        }

        return Institution::query()
            ->whereKey($proposal->institution_id)
            ->where('is_active', true)
            ->whereHas('coordinatorAssignments', function (Builder $query) use ($coordinator) {
                $query->where('coordinator_id', $coordinator->id)
                    ->whereNull('revoked_at');
            })
            ->exists();
    }

    public function lockAllows(User $coordinator, Proposal $proposal): bool
    {
        if (
            ! $coordinator->active
            || ! $coordinator->hasRole('coordinator')
            || ! $proposal->institution_id
        ) {
            return false;
        }

        $institution = Institution::query()
            ->whereKey($proposal->institution_id)
            ->where('is_active', true)
            ->lockForUpdate()
            ->first();

        if (! $institution) {
            return false;
        }

        return CoordinatorInstitution::query()
            ->where('coordinator_id', $coordinator->id)
            ->where('institution_id', $institution->id)
            ->whereNull('revoked_at')
            ->lockForUpdate()
            ->first() !== null;
    }

    public function constrainProposals(Builder $query, User $coordinator): Builder
    {
        return $query->whereNotNull('institution_id')
            ->whereHas('institution', function (Builder $institutionQuery) use ($coordinator) {
                $institutionQuery->where('is_active', true)
                    ->whereHas('coordinatorAssignments', function (Builder $assignmentQuery) use ($coordinator) {
                        $assignmentQuery->where('coordinator_id', $coordinator->id)
                            ->whereNull('revoked_at');
                    });
            });
    }
}
