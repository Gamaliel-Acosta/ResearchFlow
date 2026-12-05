<?php

namespace App\Policies;

use App\Models\ProjectEvidence;
use App\Models\User;
use Illuminate\Support\Facades\Gate;

class ProjectEvidencePolicy
{
    public function view(User $user, ProjectEvidence $evidence): bool
    {
        if (! Gate::allows('view', $evidence->project)) {
            return false;
        }

        if (Gate::allows('manage', $evidence->project)) {
            return true;
        }

        if (! $user->hasRole('student')) {
            return false;
        }

        $activeMember = $evidence->project->memberships()
            ->where('user_id', $user->id)
            ->where('status', 'active')
            ->whereNull('revoked_at')
            ->exists();

        if (! $activeMember) {
            return false;
        }

        if ($evidence->classification === 'public') {
            return true;
        }

        return $evidence->classification === 'confidential'
            && $evidence->task?->assigned_to === $user->id;
    }

}
