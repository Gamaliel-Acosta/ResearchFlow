<?php

namespace App\Policies;

use App\Models\ProjectTask;
use App\Models\User;
use Illuminate\Support\Facades\Gate;

class ProjectTaskPolicy
{
    public function view(User $user, ProjectTask $task): bool
    {
        if (! Gate::allows('view', $task->project)) {
            return false;
        }

        if (Gate::allows('manage', $task->project)) {
            return true;
        }

        return $user->hasRole('student')
            && $task->assigned_to === $user->id
            && $task->project->memberships()
                ->where('user_id', $user->id)
                ->where('status', 'active')
                ->whereNull('revoked_at')
                ->exists();
    }

    public function manage(User $user, ProjectTask $task): bool
    {
        return Gate::allows('manage', $task->project);
    }

    public function updateStatus(User $user, ProjectTask $task): bool
    {
        if (Gate::allows('manage', $task->project)) {
            return true;
        }

        return $user->active
            && $user->hasRole('student')
            && $task->assigned_to === $user->id
            && $task->project->memberships()
                ->where('user_id', $user->id)
                ->where('status', 'active')
                ->whereNull('revoked_at')
                ->exists();
    }
}
