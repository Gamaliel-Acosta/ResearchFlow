<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\ProjectResource;
use App\Models\Project;
use App\Services\CoordinatorScopeService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

class ProjectController extends Controller
{
    public function index(Request $request, CoordinatorScopeService $scope): JsonResponse
    {
        Gate::authorize('viewAny', Project::class);
        $user = $request->user();

        $projects = Project::query()
            ->with(['proposal.researcher', 'sourceRevision', 'institution'])
            ->where(function ($visibility) use ($user, $scope) {
                $hasBranch = false;
                if ($user->hasRole('researcher')) {
                    $visibility->whereHas('proposal', fn ($query) => $query->where('researcher_id', $user->id));
                    $hasBranch = true;
                }
                if ($user->hasRole('coordinator')) {
                    $method = $hasBranch ? 'orWhereHas' : 'whereHas';
                    $visibility->{$method}('proposal', fn ($query) => $scope->constrainProposals($query, $user));
                    $hasBranch = true;
                }
                if ($user->hasRole('student')) {
                    $method = $hasBranch ? 'orWhereHas' : 'whereHas';
                    $visibility->{$method}('memberships', fn ($query) => $query
                        ->where('user_id', $user->id)
                        ->where('status', 'active')
                        ->whereNull('revoked_at'));
                }
            })
            ->orderByDesc('activated_at')
            ->paginate(min(max((int) $request->query('per_page', 25), 1), 100));

        return ProjectResource::collection($projects)->response();
    }

    public function show(Project $project): ProjectResource
    {
        Gate::authorize('view', $project);

        return new ProjectResource($project->load(['proposal.researcher', 'sourceRevision', 'institution']));
    }

    public function update(Request $request, Project $project): ProjectResource
    {
        Gate::authorize('manage', $project);

        $validated = $request->validate([
            'title' => ['sometimes', 'required', 'string', 'max:255'],
            'description' => ['sometimes', 'nullable', 'string', 'max:20000'],
            'status' => ['sometimes', 'required', 'in:active,suspended,completed'],
        ]);

        if ($validated === []) {
            abort(422, 'Debe proporcionar al menos un campo editable.');
        }

        DB::transaction(function () use ($project, $validated) {
            $locked = Project::query()->whereKey($project->id)->lockForUpdate()->firstOrFail();
            $locked->update($validated);
        });

        return new ProjectResource($project->refresh()->load(['proposal.researcher', 'sourceRevision', 'institution']));
    }
}
