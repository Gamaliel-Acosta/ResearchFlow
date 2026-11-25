<?php

namespace App\Policies;

use App\Models\Project;
use App\Models\ProjectTask;
use App\Models\User;
use App\Services\CoordinatorScopeService;

class ProjectPolicy
{
    public function __construct(private readonly CoordinatorScopeService $coordinatorScope) {}

    public function viewAny(User $user): bool
    {
        return $user->active && $user->hasAnyRole(['researcher', 'student', 'coordinator']);
    }

    public function view(User $user, Project $project): bool
    {
        if (! $user->active) {
            return false;
        }

        if ($user->hasRole('researcher') && $project->proposal?->researcher_id === $user->id) {
            return true;
        }

        if ($user->hasRole('coordinator') && $this->coordinatorScope->allows($user, $project->proposal)) {
            return true;
        }

        return $user->hasRole('student')
            && $project->memberships()
                ->where('user_id', $user->id)
                ->where('status', 'active')
                ->whereNull('revoked_at')
                ->exists();
    }

    public function manage(User $user, Project $project): bool
    {
        return $user->active
            && (
                ($user->hasRole('researcher') && $project->proposal?->researcher_id === $user->id)
                || ($user->hasRole('coordinator') && $this->coordinatorScope->allows($user, $project->proposal))
            );
    }

    public function uploadEvidence(User $user, Project $project, ProjectTask $task): bool
    {
        if ($task->project_id !== $project->id || ! $this->view($user, $project)) {
            return false;
        }

        if ($this->manage($user, $project)) {
            return true;
        }

        return $user->active
            && $user->hasRole('student')
            && $task->assigned_to === $user->id
            && $project->memberships()
                ->where('user_id', $user->id)
                ->where('status', 'active')
                ->whereNull('revoked_at')
                ->exists();
    }
}
