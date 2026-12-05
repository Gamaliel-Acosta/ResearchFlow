<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\ProjectMembershipResource;
use App\Models\Project;
use App\Models\ProjectMembership;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

class ProjectMembershipController extends Controller
{
    public function index(Project $project): JsonResponse
    {
        Gate::authorize('view', $project);

        $memberships = $project->memberships()
            ->where('status', 'active')
            ->whereNull('revoked_at')
            ->whereHas('user', fn ($query) => $query->where('active', true))
            ->with(['user.roles', 'addedBy', 'revokedBy'])
            ->orderBy('joined_at')
            ->get();

        return ProjectMembershipResource::collection($memberships)->response();
    }

    public function history(Project $project): JsonResponse
    {
        Gate::authorize('manage', $project);

        return ProjectMembershipResource::collection(
            $project->memberships()->with(['user.roles', 'addedBy', 'revokedBy'])->orderByDesc('joined_at')->get()
        )->response();
    }

    public function store(Request $request, Project $project): JsonResponse
    {
        Gate::authorize('manage', $project);
        $this->ensureProjectActive($project);

        $data = $request->validate([
            'user_id' => ['required', 'uuid', 'exists:users,id'],
        ]);
        $member = User::query()->findOrFail($data['user_id']);

        if ($member->id === $request->user()->id) {
            throw ValidationException::withMessages([
                'user_id' => 'No se permite que el estudiante se agregue a sí mismo.',
            ]);
        }
        if (! $member->active || ! $member->hasRole('student')) {
            throw ValidationException::withMessages([
                'user_id' => 'Solo se pueden incorporar cuentas estudiantiles activas.',
            ]);
        }

        $membership = DB::transaction(function () use ($project, $member, $request) {
            Project::query()->whereKey($project->id)->lockForUpdate()->firstOrFail();

            if ($project->memberships()
                ->where('user_id', $member->id)
                ->where('status', 'active')
                ->whereNull('revoked_at')
                ->exists()) {
                throw ValidationException::withMessages([
                    'user_id' => 'El estudiante ya tiene una membresía activa en este proyecto.',
                ]);
            }

            return $project->memberships()->create([
                'user_id' => $member->id,
                'added_by' => $request->user()->id,
                'joined_at' => now(),
                'status' => 'active',
            ])->load(['user.roles', 'addedBy', 'revokedBy']);
        }, attempts: 3);

        return (new ProjectMembershipResource($membership))
            ->response()
            ->setStatusCode(201);
    }

    public function deactivate(
        Project $project,
        ProjectMembership $membership
    ): ProjectMembershipResource {
        Gate::authorize('manage', $project);
        $this->assertBelongsToProject($project, $membership);
        $this->ensureProjectActive($project);

        $membership = DB::transaction(function () use ($project, $membership) {
            Project::query()->whereKey($project->id)->lockForUpdate()->firstOrFail();
            $locked = ProjectMembership::query()->whereKey($membership->id)->lockForUpdate()->firstOrFail();

            if (! $locked->isActive()) {
                throw ValidationException::withMessages([
                    'membership' => 'La membresía no está activa.',
                ]);
            }

            $locked->update([
                'status' => 'revoked',
                'revoked_by' => request()->user()->id,
                'revoked_at' => now(),
            ]);

            return $locked->refresh()->load(['user.roles', 'addedBy', 'revokedBy']);
        }, attempts: 3);

        return new ProjectMembershipResource($membership);
    }

    public function reactivate(
        Request $request,
        Project $project,
        ProjectMembership $membership
    ): JsonResponse {
        Gate::authorize('manage', $project);
        $this->assertBelongsToProject($project, $membership);
        $this->ensureProjectActive($project);

        $newMembership = DB::transaction(function () use ($request, $project, $membership) {
            Project::query()->whereKey($project->id)->lockForUpdate()->firstOrFail();
            $oldMembership = ProjectMembership::query()
                ->whereKey($membership->id)
                ->with('user')
                ->lockForUpdate()
                ->firstOrFail();

            if ($oldMembership->isActive() || ! $oldMembership->user->active || ! $oldMembership->user->hasRole('student')) {
                throw ValidationException::withMessages([
                    'membership' => 'Solo se puede reactivar una membresía revocada de un estudiante activo.',
                ]);
            }
            if ($project->memberships()
                ->where('user_id', $oldMembership->user_id)
                ->where('status', 'active')
                ->whereNull('revoked_at')
                ->exists()) {
                throw ValidationException::withMessages([
                    'membership' => 'El estudiante ya tiene una membresía activa.',
                ]);
            }

            return $project->memberships()->create([
                'user_id' => $oldMembership->user_id,
                'added_by' => $request->user()->id,
                'joined_at' => now(),
                'status' => 'active',
            ])->load(['user.roles', 'addedBy', 'revokedBy']);
        }, attempts: 3);

        return (new ProjectMembershipResource($newMembership))
            ->response()
            ->setStatusCode(201);
    }

    private function assertBelongsToProject(Project $project, ProjectMembership $membership): void
    {
        abort_unless($membership->project_id === $project->id, 404);
    }

    private function ensureProjectActive(Project $project): void
    {
        if ($project->status !== Project::STATUS_ACTIVE) {
            throw ValidationException::withMessages([
                'project' => 'No se pueden cambiar integrantes de un proyecto que no está activo.',
            ]);
        }
    }
}
