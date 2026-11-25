<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\ProjectMilestoneResource;
use App\Http\Resources\ProjectTaskEventResource;
use App\Http\Resources\ProjectTaskResource;
use App\Models\Project;
use App\Models\ProjectMilestone;
use App\Models\ProjectTask;
use App\Models\ProjectTaskEvent;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

class ProjectPlanningController extends Controller
{
    public function milestones(Project $project): JsonResponse
    {
        Gate::authorize('view', $project);
        $milestones = $project->milestones()
            ->withCount('tasks')
            ->withCount(['tasks as completed_tasks_count' => fn ($query) => $query->where('status', 'completed')])
            ->orderBy('target_date')
            ->get();

        return ProjectMilestoneResource::collection($milestones)->response();
    }

    public function createMilestone(Request $request, Project $project): JsonResponse
    {
        Gate::authorize('manage', $project);
        $this->ensureProjectActive($project);
        $data = $request->validate([
            'title' => ['required', 'string', 'max:180'],
            'description' => ['nullable', 'string', 'max:10000'],
            'target_date' => ['nullable', 'date'],
        ]);

        $milestone = $project->milestones()->create([
            ...$data,
            'created_by' => $request->user()->id,
        ]);

        return (new ProjectMilestoneResource($milestone))
            ->response()
            ->setStatusCode(201);
    }

    public function updateMilestone(
        Request $request,
        Project $project,
        ProjectMilestone $milestone
    ): ProjectMilestoneResource {
        Gate::authorize('manage', $project);
        abort_unless($milestone->project_id === $project->id, 404);
        $this->ensureProjectActive($project);

        $data = $request->validate([
            'title' => ['sometimes', 'required', 'string', 'max:180'],
            'description' => ['sometimes', 'nullable', 'string', 'max:10000'],
            'target_date' => ['sometimes', 'nullable', 'date'],
        ]);
        if ($data === []) {
            throw ValidationException::withMessages(['milestone' => 'Debe proporcionar cambios.']);
        }
        $milestone->update($data);

        return new ProjectMilestoneResource($milestone->refresh());
    }

    public function tasks(Project $project): JsonResponse
    {
        Gate::authorize('view', $project);
        $query = $project->tasks()->with([
            'assignee.roles',
            'evidences.task',
            'evidences.project',
            'evidences.uploader',
        ]);
        if (! Gate::allows('manage', $project)) {
            $query->where('assigned_to', request()->user()->id);
        }

        return ProjectTaskResource::collection($query->orderBy('due_date')->get())->response();
    }

    public function createTask(Request $request, Project $project): JsonResponse
    {
        Gate::authorize('manage', $project);
        $this->ensureProjectActive($project);

        $data = $request->validate([
            'milestone_id' => ['nullable', 'uuid', 'exists:project_milestones,id'],
            'assigned_to' => ['required', 'uuid', 'exists:users,id'],
            'title' => ['required', 'string', 'max:180'],
            'description' => ['nullable', 'string', 'max:10000'],
            'priority' => ['sometimes', 'required', 'in:low,medium,high'],
            'due_date' => ['nullable', 'date'],
        ]);

        $this->validateMilestone($project, $data['milestone_id'] ?? null);
        $assignee = User::query()->findOrFail($data['assigned_to']);
        $this->validateAssignee($project, $assignee);

        $task = DB::transaction(function () use ($request, $project, $data) {
            $task = $project->tasks()->create([
                ...$data,
                'created_by' => $request->user()->id,
                'priority' => $data['priority'] ?? 'medium',
                'status' => 'todo',
            ]);
            $this->recordEvent($task, $request->user()->id, 'created', [
                'title' => $task->title,
                'assigned_to' => $task->assigned_to,
                'status' => $task->status,
            ]);

            return $task->load(['assignee.roles', 'evidences']);
        });

        return (new ProjectTaskResource($task))->response()->setStatusCode(201);
    }

    public function updateTask(
        Request $request,
        Project $project,
        ProjectTask $task
    ): ProjectTaskResource {
        Gate::authorize('manage', $project);
        $this->assertTaskProject($project, $task);
        $this->ensureProjectActive($project);

        $data = $request->validate([
            'milestone_id' => ['sometimes', 'nullable', 'uuid', 'exists:project_milestones,id'],
            'assigned_to' => ['sometimes', 'required', 'uuid', 'exists:users,id'],
            'title' => ['sometimes', 'required', 'string', 'max:180'],
            'description' => ['sometimes', 'nullable', 'string', 'max:10000'],
            'priority' => ['sometimes', 'required', 'in:low,medium,high'],
            'due_date' => ['sometimes', 'nullable', 'date'],
        ]);
        if ($data === []) {
            throw ValidationException::withMessages(['task' => 'Debe proporcionar cambios.']);
        }
        $this->validateMilestone($project, $data['milestone_id'] ?? $task->milestone_id);
        if (isset($data['assigned_to'])) {
            $this->validateAssignee($project, User::query()->findOrFail($data['assigned_to']));
        }

        DB::transaction(function () use ($request, $task, $data) {
            $locked = ProjectTask::query()->whereKey($task->id)->lockForUpdate()->firstOrFail();
            $before = $locked->only(array_keys($data));
            $locked->update($data);
            $changes = [];
            foreach (array_keys($data) as $key) {
                if ($before[$key] != $locked->getAttribute($key)) {
                    $changes[$key] = [
                        'from' => $before[$key],
                        'to' => $locked->getAttribute($key),
                    ];
                }
            }
            if ($changes !== []) {
                $this->recordEvent($locked, $request->user()->id, 'updated', $changes);
            }
        });

        return new ProjectTaskResource(
            $task->refresh()->load(['assignee.roles', 'evidences'])
        );
    }

    public function updateTaskStatus(
        Request $request,
        Project $project,
        ProjectTask $task
    ): ProjectTaskResource {
        $this->assertTaskProject($project, $task);
        Gate::authorize('updateStatus', $task);
        $this->ensureProjectActive($project);
        $data = $request->validate([
            'status' => ['required', 'in:todo,in_progress,in_review,completed'],
        ]);

        DB::transaction(function () use ($request, $task, $data) {
            $locked = ProjectTask::query()->whereKey($task->id)->lockForUpdate()->firstOrFail();
            if ($locked->status !== $data['status']) {
                $previous = $locked->status;
                $locked->update(['status' => $data['status']]);
                $this->recordEvent($locked, $request->user()->id, 'status_updated', [
                    'status' => ['from' => $previous, 'to' => $locked->status],
                ]);
            }
        });

        return new ProjectTaskResource(
            $task->refresh()->load(['assignee.roles', 'evidences'])
        );
    }

    public function taskHistory(Project $project, ProjectTask $task): JsonResponse
    {
        $this->assertTaskProject($project, $task);
        Gate::authorize('view', $task);

        return ProjectTaskEventResource::collection(
            $task->events()->with('actor')->get()
        )->response();
    }

    private function validateMilestone(Project $project, ?string $milestoneId): void
    {
        if ($milestoneId && ! $project->milestones()->whereKey($milestoneId)->exists()) {
            throw ValidationException::withMessages([
                'milestone_id' => 'El hito debe pertenecer al mismo proyecto.',
            ]);
        }
    }

    private function validateAssignee(Project $project, User $assignee): void
    {
        if (! $assignee->active) {
            throw ValidationException::withMessages(['assigned_to' => 'La cuenta asignada debe estar activa.']);
        }
        if ($assignee->hasRole('student')) {
            $isMember = $project->memberships()
                ->where('user_id', $assignee->id)
                ->where('status', 'active')
                ->whereNull('revoked_at')
                ->exists();
            if (! $isMember) {
                throw ValidationException::withMessages([
                    'assigned_to' => 'El estudiante debe tener una membresía activa en el proyecto.',
                ]);
            }

            return;
        }
        if ($project->proposal?->researcher_id !== $assignee->id) {
            throw ValidationException::withMessages([
                'assigned_to' => 'Solo se pueden asignar tareas a integrantes estudiantiles activos o al investigador responsable.',
            ]);
        }
    }

    private function assertTaskProject(Project $project, ProjectTask $task): void
    {
        abort_unless($task->project_id === $project->id, 404);
    }

    private function ensureProjectActive(Project $project): void
    {
        if ($project->status !== Project::STATUS_ACTIVE) {
            throw ValidationException::withMessages([
                'project' => 'El seguimiento solo puede modificarse mientras el proyecto está activo.',
            ]);
        }
    }

    private function recordEvent(ProjectTask $task, string $actorId, string $action, array $changes): void
    {
        ProjectTaskEvent::create([
            'task_id' => $task->id,
            'actor_id' => $actorId,
            'action' => $action,
            'changes' => $changes,
            'created_at' => now(),
        ]);
    }
}
