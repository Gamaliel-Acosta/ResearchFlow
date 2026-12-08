<?php

namespace App\Services;

use App\Models\CoordinatorDecision;
use App\Models\Evaluation;
use App\Models\Institution;
use App\Models\Project;
use App\Models\ProjectEvidence;
use App\Models\ProjectTask;
use App\Models\ProjectTaskEvent;
use App\Models\Proposal;
use App\Models\ProposalRevisionEvaluator;
use App\Models\Role;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Facades\DB;

class DashboardService
{
    public function __construct(
        private readonly CoordinatorScopeService $coordinatorScope
    ) {}

    public function forUser(User $user): array
    {
        $user->loadMissing('roles');
        $roles = $user->roles->pluck('code')->all();
        $metrics = [];
        $charts = [];

        if (in_array(Role::RESEARCHER, $roles, true)) {
            $proposals = $this->proposalsForRole($user, Role::RESEARCHER);
            $proposalStates = $this->proposalStateCounts($proposals);
            $projects = $this->projectsForRole($user, Role::RESEARCHER);
            $tasks = $this->tasksForRole($user, Role::RESEARCHER);

            $metrics = [
                ...$metrics,
                $this->metric('researcher_proposals', 'Propuestas registradas', (clone $proposals)->count()),
                $this->metric('researcher_in_review', 'Propuestas en revisión', $proposalStates['in_review']),
                $this->metric('researcher_changes', 'Propuestas que requieren cambios', $proposalStates['requires_changes']),
                $this->metric('researcher_approved', 'Propuestas aprobadas', $proposalStates['approved']),
                $this->metric('researcher_active_projects', 'Proyectos activos', (clone $projects)->where('status', Project::STATUS_ACTIVE)->count()),
                $this->metric('researcher_pending_tasks', 'Tareas pendientes', (clone $tasks)->whereIn('status', ['todo', 'in_progress', 'in_review'])->count()),
                $this->metric('researcher_completed_tasks', 'Tareas completadas', (clone $tasks)->where('status', 'completed')->count()),
                $this->metric('researcher_evidences', 'Evidencias registradas', $this->evidencesForProjects($user, [Role::RESEARCHER])->count()),
            ];
        }

        if (in_array(Role::STUDENT, $roles, true)) {
            $projects = $this->projectsForRole($user, Role::STUDENT);
            $tasks = $this->tasksForRole($user, Role::STUDENT);

            $metrics = [
                ...$metrics,
                $this->metric('student_projects', 'Proyectos con membresía activa', (clone $projects)->count()),
                $this->metric('student_assigned_tasks', 'Tareas asignadas', (clone $tasks)->count()),
                $this->metric('student_pending_tasks', 'Tareas pendientes', (clone $tasks)->whereIn('status', ['todo', 'in_progress', 'in_review'])->count()),
                $this->metric('student_completed_tasks', 'Tareas completadas', (clone $tasks)->where('status', 'completed')->count()),
                $this->metric('student_evidences', 'Evidencias accesibles', $this->evidencesForProjects($user, [Role::STUDENT])->count()),
            ];
        }

        if (in_array(Role::EVALUATOR, $roles, true)) {
            $assignments = $this->evaluatorAssignments($user);

            $metrics = [
                ...$metrics,
                $this->metric('evaluator_assigned', 'Revisiones asignadas', (clone $assignments)->count()),
                $this->metric('evaluator_pending', 'Evaluaciones pendientes', (clone $assignments)
                    ->where('status', 'assigned')
                    ->whereDoesntHave('evaluation', fn (Builder $query) => $query->where('status', Evaluation::STATUS_SUBMITTED))
                    ->count()),
                $this->metric('evaluator_submitted', 'Evaluaciones enviadas', (clone $assignments)
                    ->whereHas('evaluation', fn (Builder $query) => $query->where('status', Evaluation::STATUS_SUBMITTED))
                    ->count()),
            ];
        }

        if (in_array(Role::COORDINATOR, $roles, true)) {
            $proposals = $this->proposalsForRole($user, Role::COORDINATOR);
            $proposalStates = $this->proposalStateCounts($proposals);
            $projects = $this->projectsForRole($user, Role::COORDINATOR);
            $assignments = $this->coordinatorAssignments($user);

            $metrics = [
                ...$metrics,
                $this->metric('coordinator_proposals', 'Propuestas en instituciones asignadas', (clone $proposals)->count()),
                $this->metric('coordinator_unassigned', 'Propuestas pendientes de asignación', $this->proposalsPendingAssignment($proposals)),
                $this->metric('coordinator_pending_evaluations', 'Evaluaciones pendientes', (clone $assignments)
                    ->where('status', 'assigned')
                    ->whereDoesntHave('evaluation', fn (Builder $query) => $query->where('status', Evaluation::STATUS_SUBMITTED))
                    ->count()),
                $this->metric('coordinator_decisions', 'Propuestas listas para decisión', $this->proposalsReadyForDecision($proposals)),
                $this->metric('coordinator_approved', 'Propuestas con decisión favorable', $proposalStates['approved']),
                $this->metric('coordinator_active_projects', 'Proyectos activos', (clone $projects)->where('status', Project::STATUS_ACTIVE)->count()),
            ];

            $charts[] = $this->evaluationVerdictChart($assignments);
        }

        if (in_array(Role::ADMIN, $roles, true)) {
            $metrics = [
                ...$metrics,
                $this->metric('admin_users', 'Usuarios totales', User::query()->count()),
                $this->metric('admin_active_users', 'Usuarios activos', User::query()->where('active', true)->count()),
                $this->metric('admin_inactive_users', 'Usuarios inactivos', User::query()->where('active', false)->count()),
                $this->metric('admin_institutions', 'Instituciones', Institution::query()->count()),
                $this->metric('admin_proposals', 'Propuestas registradas', Proposal::query()->count()),
                $this->metric('admin_projects', 'Proyectos registrados', Project::query()->count()),
            ];

            $charts[] = $this->userRolesChart();
            $charts[] = $this->userStatusChart();
            $charts[] = $this->databaseStatusChart('Propuestas por estado', Proposal::query(), ['draft', 'submitted']);
            $charts[] = $this->databaseStatusChart('Proyectos por estado', Project::query(), ['active', 'suspended', 'completed']);
        }

        if (! in_array(Role::ADMIN, $roles, true)
            && (in_array(Role::RESEARCHER, $roles, true) || in_array(Role::COORDINATOR, $roles, true) || in_array(Role::EVALUATOR, $roles, true))) {
            $charts[] = $this->proposalStatusChart($this->visibleProposals($user));
        }

        if (in_array(Role::RESEARCHER, $roles, true) || in_array(Role::STUDENT, $roles, true) || in_array(Role::COORDINATOR, $roles, true)) {
            $tasks = $this->visibleTasks($user);
            if (! in_array(Role::ADMIN, $roles, true)) {
                $projects = $this->visibleProjects($user);
                $charts[] = $this->databaseStatusChart('Proyectos por estado', $projects, ['active', 'suspended', 'completed']);
            }
            $charts[] = $this->databaseStatusChart('Tareas por estado', $tasks, ProjectTask::STATUSES);
        }

        return [
            'roles' => $roles,
            'metrics' => $metrics,
            'charts' => $charts,
            'proposals' => $this->recentProposals($user),
            'assignments' => $this->recentAssignments($user),
            'projects' => $this->recentProjects($user),
            'tasks' => $this->upcomingTasks($user),
            'milestones' => $this->upcomingMilestones($user),
            'evidences' => $this->recentEvidences($user),
            'activity' => $this->recentActivity($user),
            'users' => in_array(Role::ADMIN, $roles, true) ? $this->recentUsers() : [],
            'institutions' => in_array(Role::ADMIN, $roles, true) ? $this->recentInstitutions() : [],
        ];
    }

    private function metric(string $key, string $label, int $value): array
    {
        return compact('key', 'label', 'value');
    }

    private function proposalsForRole(User $user, string $role): Builder
    {
        $query = Proposal::query();

        if ($role === Role::RESEARCHER) {
            return $query->where('researcher_id', $user->id);
        }

        if ($role === Role::COORDINATOR) {
            return $this->coordinatorScope->constrainProposals($query, $user);
        }

        return $query
            ->whereHas('currentRevision', fn (Builder $revision) => $revision
                ->where('status', 'submitted')
                ->whereHas('assignments', fn (Builder $assignments) => $assignments
                    ->where('evaluator_id', $user->id)
                    ->whereIn('status', ['assigned', 'completed'])));
    }

    private function visibleProposals(User $user): Builder
    {
        return Proposal::query()->where(function (Builder $query) use ($user) {
            $hasScope = false;
            foreach ([Role::RESEARCHER, Role::EVALUATOR, Role::COORDINATOR] as $role) {
                if (! $user->hasRole($role)) {
                    continue;
                }

                $method = $hasScope ? 'orWhere' : 'where';
                $query->{$method}(function (Builder $roleQuery) use ($user, $role) {
                    $this->applyProposalRoleScope($roleQuery, $user, $role);
                });
                $hasScope = true;
            }
        });
    }

    private function applyProposalRoleScope(Builder $query, User $user, string $role): void
    {
        if ($role === Role::RESEARCHER) {
            $query->where('researcher_id', $user->id);

            return;
        }

        if ($role === Role::COORDINATOR) {
            $this->coordinatorScope->constrainProposals($query, $user);

            return;
        }

        $query->whereHas('currentRevision', fn (Builder $revision) => $revision
            ->where('status', 'submitted')
            ->whereHas('assignments', fn (Builder $assignments) => $assignments
                ->where('evaluator_id', $user->id)
                ->whereIn('status', ['assigned', 'completed'])));
    }

    private function proposalStateCounts(Builder $proposals): array
    {
        $latestDecisions = CoordinatorDecision::query()
            ->select('proposal_id', 'revision_id', DB::raw('MAX(decision_number) as latest_decision_number'))
            ->groupBy('proposal_id', 'revision_id');

        $counts = (clone $proposals)
            ->leftJoinSub($latestDecisions, 'latest_revision_decisions', function ($join) {
                $join->on('latest_revision_decisions.proposal_id', '=', 'proposals.id')
                    ->on('latest_revision_decisions.revision_id', '=', 'proposals.current_revision_id');
            })
            ->leftJoin('coordinator_decisions as current_decision', function ($join) {
                $join->on('current_decision.proposal_id', '=', 'proposals.id')
                    ->on('current_decision.revision_id', '=', 'proposals.current_revision_id')
                    ->on('current_decision.decision_number', '=', 'latest_revision_decisions.latest_decision_number');
            })
            ->selectRaw(
                'COALESCE(SUM(CASE WHEN proposals.status = ? THEN 1 ELSE 0 END), 0) as draft_count',
                [Proposal::STATUS_DRAFT]
            )
            ->selectRaw(
                'COALESCE(SUM(CASE WHEN proposals.status = ? AND current_decision.id IS NULL THEN 1 ELSE 0 END), 0) as in_review_count',
                [Proposal::STATUS_SUBMITTED]
            )
            ->selectRaw(
                'COALESCE(SUM(CASE WHEN current_decision.decision = ? THEN 1 ELSE 0 END), 0) as requires_changes_count',
                ['requires_changes']
            )
            ->selectRaw(
                'COALESCE(SUM(CASE WHEN current_decision.decision = ? THEN 1 ELSE 0 END), 0) as approved_count',
                ['favorable']
            )
            ->selectRaw(
                'COALESCE(SUM(CASE WHEN current_decision.decision = ? THEN 1 ELSE 0 END), 0) as unfavorable_count',
                ['unfavorable']
            )
            ->first();

        return [
            'draft' => (int) $counts->draft_count,
            'in_review' => (int) $counts->in_review_count,
            'requires_changes' => (int) $counts->requires_changes_count,
            'approved' => (int) $counts->approved_count,
            'unfavorable' => (int) $counts->unfavorable_count,
        ];
    }

    private function proposalsPendingAssignment(Builder $proposals): int
    {
        return (clone $proposals)
            ->where('status', Proposal::STATUS_SUBMITTED)
            ->whereHas('currentRevision', fn (Builder $revision) => $revision
                ->where('status', 'submitted')
                ->whereDoesntHave('assignments', fn (Builder $assignments) => $assignments
                    ->whereIn('status', ['assigned', 'completed']))
            )
            ->count();
    }

    private function proposalsReadyForDecision(Builder $proposals): int
    {
        return (clone $proposals)
            ->where('status', Proposal::STATUS_SUBMITTED)
            ->whereDoesntHave('coordinatorDecisions', fn (Builder $decision) => $decision
                ->whereColumn('revision_id', 'proposals.current_revision_id'))
            ->whereHas('currentRevision', fn (Builder $revision) => $revision
                ->where('status', 'submitted')
                ->whereHas('assignments', fn (Builder $assignments) => $assignments
                    ->where('status', 'completed')
                    ->whereHas('evaluation', fn (Builder $evaluation) => $evaluation
                        ->where('status', Evaluation::STATUS_SUBMITTED)), '>=', 2)
                ->whereDoesntHave('assignments', fn (Builder $assignments) => $assignments->where('status', 'assigned'))
            )
            ->count();
    }

    private function evaluatorAssignments(User $user): Builder
    {
        return ProposalRevisionEvaluator::query()
            ->where('evaluator_id', $user->id)
            ->whereIn('status', ['assigned', 'completed'])
            ->whereHas('revision', fn (Builder $revision) => $revision
                ->where('status', 'submitted')
                ->whereHas('proposal', fn (Builder $proposal) => $proposal
                    ->whereColumn('proposals.current_revision_id', 'proposal_revisions.id')));
    }

    private function coordinatorAssignments(User $user): Builder
    {
        return ProposalRevisionEvaluator::query()
            ->whereIn('status', ['assigned', 'completed'])
            ->whereHas('revision', fn (Builder $revision) => $revision
                ->where('status', 'submitted')
                ->whereHas('proposal', fn (Builder $proposal) => $proposal
                    ->whereColumn('proposals.current_revision_id', 'proposal_revisions.id')
                    ->where(fn (Builder $scope) => $this->coordinatorScope->constrainProposals($scope, $user))));
    }

    private function projectsForRole(User $user, string $role): Builder
    {
        return $this->visibleProjects($user, [$role]);
    }

    private function visibleProjects(User $user, ?array $roles = null): Builder
    {
        $roles ??= [Role::RESEARCHER, Role::COORDINATOR, Role::STUDENT];

        return Project::query()->where(function (Builder $visibility) use ($user, $roles) {
            $hasScope = false;
            foreach ($roles as $role) {
                if (! $user->hasRole($role)) {
                    continue;
                }

                $method = $hasScope ? 'orWhere' : 'where';
                $visibility->{$method}(function (Builder $branch) use ($user, $role) {
                    $this->applyProjectRoleScope($branch, $user, $role);
                });
                $hasScope = true;
            }
        });
    }

    private function applyProjectRoleScope(Builder $query, User $user, string $role): void
    {
        if ($role === Role::RESEARCHER) {
            $query->whereHas('proposal', fn (Builder $proposal) => $proposal->where('researcher_id', $user->id));

            return;
        }

        if ($role === Role::COORDINATOR) {
            $query->whereHas('proposal', fn (Builder $proposal) => $this->coordinatorScope
                ->constrainProposals($proposal, $user));

            return;
        }

        $query->whereHas('memberships', fn (Builder $membership) => $membership
            ->where('user_id', $user->id)
            ->where('status', 'active')
            ->whereNull('revoked_at'));
    }

    private function visibleTasks(User $user, ?array $roles = null): Builder
    {
        $roles ??= [Role::RESEARCHER, Role::COORDINATOR, Role::STUDENT];

        return $this->applyTaskVisibility(ProjectTask::query(), $user, $roles);
    }

    private function applyTaskVisibility(Builder $query, User $user, ?array $roles = null): Builder
    {
        $roles ??= [Role::RESEARCHER, Role::COORDINATOR, Role::STUDENT];

        return $query->where(function (Builder $visibility) use ($user, $roles) {
            $hasScope = false;
            foreach ($roles as $role) {
                if (! $user->hasRole($role)) {
                    continue;
                }

                $method = $hasScope ? 'orWhere' : 'where';
                $visibility->{$method}(function (Builder $branch) use ($user, $role) {
                    if ($role === Role::STUDENT) {
                        $branch->where('assigned_to', $user->id)
                            ->whereHas('project.memberships', fn (Builder $membership) => $membership
                                ->where('user_id', $user->id)
                                ->where('status', 'active')
                                ->whereNull('revoked_at'));

                        return;
                    }

                    $branch->whereHas('project', fn (Builder $project) => $this->applyProjectRoleScope($project, $user, $role));
                });
                $hasScope = true;
            }
        });
    }

    private function tasksForRole(User $user, string $role): Builder
    {
        return $this->visibleTasks($user, [$role]);
    }

    private function evidencesForProjects(User $user, ?array $roles = null): Builder
    {
        $roles ??= [Role::RESEARCHER, Role::COORDINATOR, Role::STUDENT];

        return ProjectEvidence::query()->where(function (Builder $visibility) use ($user, $roles) {
            $hasScope = false;
            foreach ([Role::RESEARCHER, Role::COORDINATOR] as $role) {
                if (! in_array($role, $roles, true) || ! $user->hasRole($role)) {
                    continue;
                }

                $method = $hasScope ? 'orWhere' : 'where';
                $visibility->{$method}(fn (Builder $branch) => $branch->whereHas(
                    'project',
                    fn (Builder $project) => $this->applyProjectRoleScope($project, $user, $role)
                ));
                $hasScope = true;
            }

            if (in_array(Role::STUDENT, $roles, true) && $user->hasRole(Role::STUDENT)) {
                $method = $hasScope ? 'orWhere' : 'where';
                $visibility->{$method}(function (Builder $studentEvidence) use ($user) {
                    $studentEvidence
                        ->whereHas('project.memberships', fn (Builder $membership) => $membership
                            ->where('user_id', $user->id)
                            ->where('status', 'active')
                            ->whereNull('revoked_at'))
                        ->where(function (Builder $classification) use ($user) {
                            $classification->where('classification', 'public')
                                ->orWhere(function (Builder $confidential) use ($user) {
                                    $confidential->where('classification', 'confidential')
                                        ->whereHas('task', fn (Builder $task) => $task->where('assigned_to', $user->id));
                                });
                        });
                });
            }
        });
    }

    private function proposalStatusChart(Builder $proposals): array
    {
        $counts = $this->proposalStateCounts($proposals);

        return [
            'key' => 'proposals',
            'title' => 'Propuestas por estado',
            'items' => [
                ['label' => 'Borrador', 'value' => $counts['draft']],
                ['label' => 'En revisión', 'value' => $counts['in_review']],
                ['label' => 'Requiere cambios', 'value' => $counts['requires_changes']],
                ['label' => 'Aprobada', 'value' => $counts['approved']],
                ['label' => 'No favorable', 'value' => $counts['unfavorable']],
            ],
        ];
    }

    private function evaluationVerdictChart(Builder $assignments): array
    {
        $counts = Evaluation::query()
            ->select('verdict', DB::raw('COUNT(*) as total'))
            ->where('status', Evaluation::STATUS_SUBMITTED)
            ->whereHas('assignment', fn (Builder $assignment) => $assignment
                ->whereIn('status', ['assigned', 'completed'])
                ->whereIn('id', (clone $assignments)->select('id')))
            ->groupBy('verdict')
            ->pluck('total', 'verdict');

        return [
            'key' => 'evaluation_verdicts',
            'title' => 'Evaluaciones enviadas por veredicto',
            'items' => collect(Evaluation::VERDICTS)
                ->map(fn (string $verdict) => [
                    'label' => $this->verdictLabel($verdict),
                    'value' => (int) ($counts[$verdict] ?? 0),
                ])
                ->all(),
        ];
    }

    private function verdictLabel(string $verdict): string
    {
        return match ($verdict) {
            'favorable' => 'Favorable',
            'requires_changes' => 'Requiere cambios',
            'unfavorable' => 'No favorable',
            default => $verdict,
        };
    }

    private function databaseStatusChart(string $title, Builder $query, array $statuses): array
    {
        $counts = (clone $query)
            ->select('status', DB::raw('COUNT(*) as total'))
            ->groupBy('status')
            ->pluck('total', 'status');

        return [
            'key' => strtolower(str_replace(' ', '_', $title)),
            'title' => $title,
            'items' => collect($statuses)
                ->map(fn (string $status) => [
                    'label' => $this->statusLabel($status),
                    'value' => (int) ($counts[$status] ?? 0),
                ])
                ->all(),
        ];
    }

    private function statusLabel(string $status): string
    {
        return match ($status) {
            'draft' => 'Borrador',
            'submitted' => 'Enviada',
            'todo' => 'Pendiente',
            'in_progress' => 'En progreso',
            'in_review' => 'En revisión',
            'completed' => 'Completada',
            'active' => 'Activo',
            'suspended' => 'Suspendido',
            default => ucfirst($status),
        };
    }

    private function userRolesChart(): array
    {
        $counts = DB::table('roles')
            ->leftJoin('user_roles', 'roles.id', '=', 'user_roles.role_id')
            ->select('roles.code', DB::raw('COUNT(DISTINCT user_roles.user_id) as total'))
            ->groupBy('roles.code')
            ->pluck('total', 'code');

        return [
            'key' => 'users_by_role',
            'title' => 'Usuarios por rol',
            'items' => collect(Role::CODES)->map(fn (string $role) => [
                'label' => $this->roleLabel($role),
                'value' => (int) ($counts[$role] ?? 0),
            ])->all(),
        ];
    }

    private function userStatusChart(): array
    {
        $counts = User::query()
            ->select('active', DB::raw('COUNT(*) as total'))
            ->groupBy('active')
            ->pluck('total', 'active');

        return [
            'key' => 'users_by_status',
            'title' => 'Usuarios por estado',
            'items' => [
                ['label' => 'Activos', 'value' => (int) ($counts[1] ?? $counts['1'] ?? 0)],
                ['label' => 'Inactivos', 'value' => (int) ($counts[0] ?? $counts['0'] ?? 0)],
            ],
        ];
    }

    private function roleLabel(string $role): string
    {
        return match ($role) {
            Role::RESEARCHER => 'Investigador',
            Role::STUDENT => 'Estudiante',
            Role::EVALUATOR => 'Evaluador',
            Role::COORDINATOR => 'Coordinador',
            Role::ADMIN => 'Administrador',
            default => $role,
        };
    }

    private function recentProposals(User $user): array
    {
        if (! $user->hasAnyRole([Role::RESEARCHER, Role::COORDINATOR, Role::EVALUATOR])) {
            return [];
        }

        return $this->visibleProposals($user)
            ->with(['currentRevision:id,proposal_id,revision_number,status,submitted_at'])
            ->latest('updated_at')
            ->limit(5)
            ->get(['id', 'title', 'status', 'current_revision_id', 'created_at', 'updated_at'])
            ->map(fn (Proposal $proposal) => [
                'id' => $proposal->id,
                'title' => $proposal->title,
                'status' => $proposal->status,
                'revision_status' => $proposal->currentRevision?->status,
                'revision_number' => $proposal->currentRevision?->revision_number,
                'updated_at' => $proposal->updated_at?->toISOString(),
            ])
            ->all();
    }

    private function recentAssignments(User $user): array
    {
        $roles = [Role::EVALUATOR, Role::COORDINATOR];
        if (! $user->hasAnyRole($roles)) {
            return [];
        }

        $query = ProposalRevisionEvaluator::query()
            ->whereIn('status', ['assigned', 'completed'])
            ->where(function (Builder $visibility) use ($user) {
                if ($user->hasRole(Role::EVALUATOR)) {
                    $visibility->whereIn('id', $this->evaluatorAssignments($user)->select('id'));
                }
                if ($user->hasRole(Role::COORDINATOR)) {
                    $method = $user->hasRole(Role::EVALUATOR) ? 'orWhereIn' : 'whereIn';
                    $visibility->{$method}('id', $this->coordinatorAssignments($user)->select('id'));
                }
            });

        return $query
            ->with([
                'revision:id,proposal_id,revision_number',
                'revision.proposal:id,title,current_revision_id',
                'evaluator:id,name',
                'evaluation:assignment_id,status,verdict,submitted_at',
            ])
            ->latest('assigned_at')
            ->limit(5)
            ->get()
            ->map(fn (ProposalRevisionEvaluator $assignment) => [
                'id' => $assignment->id,
                'proposal_title' => $assignment->revision?->proposal?->title,
                'revision_number' => $assignment->revision?->revision_number,
                'evaluator_name' => $user->hasRole(Role::COORDINATOR) ? $assignment->evaluator?->name : null,
                'assigned_at' => $assignment->assigned_at?->toISOString(),
                'status' => $assignment->evaluation?->status === Evaluation::STATUS_SUBMITTED ? 'submitted' : 'pending',
                'verdict' => $assignment->evaluation?->verdict,
            ])
            ->all();
    }

    private function recentProjects(User $user): array
    {
        if (! $user->hasAnyRole([Role::RESEARCHER, Role::STUDENT, Role::COORDINATOR])) {
            return [];
        }

        $projects = $this->visibleProjects($user)
            ->withCount([
                'tasks as tasks_count' => fn (Builder $tasks) => $this->applyTaskVisibility($tasks, $user),
                'tasks as completed_tasks_count' => fn (Builder $tasks) => $this->applyTaskVisibility($tasks, $user)
                    ->where('status', 'completed'),
            ])
            ->latest('activated_at')
            ->limit(5)
            ->get(['id', 'title', 'status', 'activated_at']);

        return $projects->map(fn (Project $project) => [
            'id' => $project->id,
            'title' => $project->title,
            'status' => $project->status,
            'activated_at' => $project->activated_at?->toISOString(),
            'tasks_count' => (int) $project->tasks_count,
            'completed_tasks_count' => (int) $project->completed_tasks_count,
        ])->all();
    }

    private function upcomingTasks(User $user): array
    {
        if (! $user->hasAnyRole([Role::RESEARCHER, Role::STUDENT, Role::COORDINATOR])) {
            return [];
        }

        return $this->visibleTasks($user)
            ->whereIn('status', ['todo', 'in_progress', 'in_review'])
            ->with('project:id,title')
            ->orderByRaw('CASE WHEN due_date IS NULL THEN 1 ELSE 0 END')
            ->orderBy('due_date')
            ->limit(6)
            ->get(['id', 'project_id', 'title', 'status', 'due_date', 'assigned_to'])
            ->map(fn (ProjectTask $task) => [
                'id' => $task->id,
                'title' => $task->title,
                'project_title' => $task->project?->title,
                'status' => $task->status,
                'due_date' => $task->due_date?->toDateString(),
            ])
            ->all();
    }

    private function upcomingMilestones(User $user): array
    {
        if (! $user->hasAnyRole([Role::RESEARCHER, Role::STUDENT, Role::COORDINATOR])) {
            return [];
        }

        return $this->visibleProjects($user)
            ->with(['milestones' => fn (HasMany $milestones) => $milestones
                ->whereNotNull('target_date')
                ->whereDate('target_date', '>=', now()->toDateString())
                ->orderBy('target_date')
                ->limit(10)])
            ->get(['id', 'title'])
            ->flatMap(fn (Project $project) => $project->milestones->map(fn ($milestone) => [
                'id' => $milestone->id,
                'title' => $milestone->title,
                'project_title' => $project->title,
                'target_date' => $milestone->target_date?->toDateString(),
            ]))
            ->sortBy('target_date')
            ->take(6)
            ->values()
            ->all();
    }

    private function recentEvidences(User $user): array
    {
        if (! $user->hasAnyRole([Role::RESEARCHER, Role::STUDENT, Role::COORDINATOR])) {
            return [];
        }

        return $this->evidencesForProjects($user)
            ->with(['project:id,title', 'task:id,title', 'uploader:id,name'])
            ->latest('uploaded_at')
            ->limit(5)
            ->get(['id', 'project_id', 'task_id', 'uploaded_by', 'classification', 'original_name', 'uploaded_at'])
            ->map(fn (ProjectEvidence $evidence) => [
                'id' => $evidence->id,
                'file_name' => $evidence->original_name,
                'classification' => $evidence->classification,
                'task_title' => $evidence->task?->title,
                'project_title' => $evidence->project?->title,
                'uploader_name' => $evidence->uploader?->name,
                'uploaded_at' => $evidence->uploaded_at?->toISOString(),
            ])
            ->all();
    }

    private function recentActivity(User $user): array
    {
        if (! $user->hasAnyRole([Role::RESEARCHER, Role::STUDENT, Role::COORDINATOR])) {
            return [];
        }

        return ProjectTaskEvent::query()
            ->whereHas('task', fn (Builder $tasks) => $this->applyTaskVisibility($tasks, $user))
            ->with(['task.project:id,title', 'actor:id,name'])
            ->latest('created_at')
            ->limit(8)
            ->get(['id', 'task_id', 'actor_id', 'action', 'created_at'])
            ->map(fn (ProjectTaskEvent $event) => [
                'id' => $event->id,
                'action' => $event->action,
                'task_title' => $event->task?->title,
                'project_title' => $event->task?->project?->title,
                'actor_name' => $event->actor?->name,
                'created_at' => $event->created_at?->toISOString(),
            ])
            ->all();
    }

    private function recentUsers(): array
    {
        return User::query()
            ->latest('created_at')
            ->limit(5)
            ->get(['id', 'name', 'email', 'active', 'created_at'])
            ->map(fn (User $user) => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'active' => $user->active,
                'created_at' => $user->created_at?->toISOString(),
            ])
            ->all();
    }

    private function recentInstitutions(): array
    {
        return Institution::query()
            ->latest('created_at')
            ->limit(5)
            ->get(['id', 'name', 'code', 'is_active', 'created_at'])
            ->map(fn (Institution $institution) => [
                'id' => $institution->id,
                'name' => $institution->name,
                'code' => $institution->code,
                'is_active' => $institution->is_active,
                'created_at' => $institution->created_at?->toISOString(),
            ])
            ->all();
    }
}
