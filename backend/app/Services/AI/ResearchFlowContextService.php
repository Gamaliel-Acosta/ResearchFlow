<?php

namespace App\Services\AI;

use App\Models\CoordinatorDecision;
use App\Models\Evaluation;
use App\Models\Institution;
use App\Models\Project;
use App\Models\Proposal;
use App\Models\ProposalRevisionEvaluator;
use App\Models\Role;
use App\Models\User;
use App\Services\CoordinatorScopeService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Str;

class ResearchFlowContextService
{
    private const MAX_CONTEXT_BYTES = 12000;

    public function __construct(
        private readonly CoordinatorScopeService $coordinatorScope,
        private readonly AssistantIntentClassifier $intentClassifier,
    ) {}

    public function retrieve(User $user, string $query): array
    {
        $intent = $this->intentClassifier->classify($query);
        $context = [];

        if ($user->active && ! in_array($intent, [AssistantIntent::GENERAL, AssistantIntent::AMBIGUOUS], true)) {
            $user->loadMissing('roles');
            $context = match ($intent) {
                AssistantIntent::PROPOSAL_STATUS,
                AssistantIntent::PROPOSAL_SUMMARY => $this->proposalContext($user, $intent, $query),
                AssistantIntent::EVALUATION_RESULT,
                AssistantIntent::EVALUATION_COMMENTS => $this->evaluationContext($user, $intent, $query),
                AssistantIntent::PROJECT_OVERVIEW,
                AssistantIntent::PROJECT_TASKS,
                AssistantIntent::PROJECT_MILESTONES,
                AssistantIntent::PROJECT_EVIDENCE => $this->projectContext($user, $intent, $query),
                AssistantIntent::ADMINISTRATION => $this->administrationContext($user, $query),
                default => [],
            };
        }

        $context = $this->shrinkToLimit($context);
        $sources = $this->sources($context);
        $context = $this->stripSourceIds($context);

        return [
            'intent' => $intent->value,
            'context' => $context,
            'context_types' => array_keys($context),
            'record_counts' => array_map(
                fn (array $records): int => array_is_list($records) ? count($records) : 1,
                $context
            ),
            'sources' => $sources,
        ];
    }

    private function proposalContext(User $user, AssistantIntent $intent, string $query): array
    {
        $proposals = $this->selectProposals($this->visibleProposals($user), $query)->take(5);
        if ($proposals->isEmpty()) {
            return [];
        }

        $includeDescription = $intent === AssistantIntent::PROPOSAL_SUMMARY;
        $context = [
            'proposals' => $proposals->map(fn (Proposal $proposal) => [
                '_source_id' => $proposal->id,
                'title' => $proposal->currentRevision?->title ?? $proposal->title,
                'status' => $proposal->status,
                'current_revision' => $proposal->currentRevision ? [
                    'number' => $proposal->currentRevision->revision_number,
                    'status' => $proposal->currentRevision->status,
                    ...($includeDescription ? [
                        'description' => $this->shortText($proposal->currentRevision->description, 500),
                    ] : []),
                ] : null,
            ])->all(),
        ];

        if (
            $user->hasRole(Role::COORDINATOR)
            && preg_match('/\b(decision|dictamen)\b/', Str::ascii(mb_strtolower($query)))
        ) {
            $proposalIds = $proposals->pluck('id')->all();
            $revisionIds = $proposals->pluck('current_revision_id')->filter()->all();
            $decisions = CoordinatorDecision::query()
                ->whereIn('proposal_id', $proposalIds)
                ->whereIn('revision_id', $revisionIds)
                ->with('proposal')
                ->orderByDesc('decision_number')
                ->limit(5)
                ->get()
                ->map(fn (CoordinatorDecision $decision) => [
                    '_source_id' => $decision->id,
                    'proposal_title' => $decision->proposal?->title,
                    'decision' => $decision->decision,
                    'observations' => $this->shortText($decision->observations, 500),
                ])->all();

            if ($decisions !== []) {
                $context['decisions'] = $decisions;
            }
        }

        return $context;
    }

    private function visibleProposals(User $user): Collection
    {
        $proposals = collect();
        if ($user->hasRole(Role::RESEARCHER)) {
            $proposals = $proposals->merge(
                Proposal::query()
                    ->where('researcher_id', $user->id)
                    ->with('currentRevision')
                    ->latest('updated_at')
                    ->limit(10)
                    ->get()
            );
        }

        if ($user->hasRole(Role::COORDINATOR)) {
            $proposals = $proposals->merge(
                $this->coordinatorScope
                    ->constrainProposals(Proposal::query(), $user)
                    ->with('currentRevision')
                    ->latest('updated_at')
                    ->limit(10)
                    ->get()
            );
        }

        if ($user->hasRole(Role::EVALUATOR)) {
            $assignments = ProposalRevisionEvaluator::query()
                ->where('evaluator_id', $user->id)
                ->whereIn('status', ['assigned', 'completed'])
                ->whereHas('revision', fn (Builder $revision) => $revision
                    ->where('status', 'submitted')
                    ->whereHas('proposal', fn (Builder $proposal) => $proposal
                        ->whereColumn('proposals.current_revision_id', 'proposal_revisions.id')))
                ->with('revision.proposal.currentRevision')
                ->latest('assigned_at')
                ->limit(10)
                ->get();

            foreach ($assignments as $assignment) {
                if ($assignment->revision?->proposal) {
                    $proposals->push($assignment->revision->proposal);
                }
            }
        }

        return $proposals
            ->unique('id')
            ->filter(fn (Proposal $proposal) => Gate::forUser($user)->allows('view', $proposal))
            ->take(10)
            ->values();
    }

    private function evaluationContext(User $user, AssistantIntent $intent, string $query): array
    {
        $entries = [];
        if ($user->hasRole(Role::EVALUATOR)) {
            $assignments = ProposalRevisionEvaluator::query()
                ->where('evaluator_id', $user->id)
                ->whereIn('status', ['assigned', 'completed'])
                ->whereHas('revision', fn (Builder $revision) => $revision
                    ->where('status', 'submitted')
                    ->whereHas('proposal', fn (Builder $proposal) => $proposal
                        ->whereColumn('proposals.current_revision_id', 'proposal_revisions.id')))
                ->with([
                    'revision.proposal',
                    'evaluation.responses.criterion',
                ])
                ->latest('assigned_at')
                ->limit(5)
                ->get();

            foreach ($assignments as $assignment) {
                $revision = $assignment->revision;
                $proposal = $revision?->proposal;
                if (
                    ! $revision
                    || ! $proposal
                    || ! Gate::forUser($user)->allows('view', $revision)
                    || ! Gate::forUser($user)->allows('view', $proposal)
                ) {
                    continue;
                }

                $entries[] = $this->formatEvaluation(
                    $proposal->title,
                    $revision->revision_number,
                    $assignment->status,
                    $assignment->evaluation,
                    $intent,
                    $assignment->evaluation?->id ?? $assignment->id,
                );
            }
        }

        if ($user->hasRole(Role::RESEARCHER) || $user->hasRole(Role::COORDINATOR)) {
            $proposals = $this->visibleProposals($user);
            $eligibleRevisionIds = $proposals
                ->filter(fn (Proposal $proposal) => $proposal->current_revision_id)
                ->pluck('current_revision_id')
                ->all();

            if ($user->hasRole(Role::RESEARCHER) && ! $user->hasRole(Role::COORDINATOR)) {
                $eligibleRevisionIds = Proposal::query()
                    ->whereIn('id', $proposals->pluck('id'))
                    ->where('researcher_id', $user->id)
                    ->whereHas('coordinatorDecisions', fn (Builder $decision) => $decision
                        ->whereColumn('coordinator_decisions.revision_id', 'proposals.current_revision_id'))
                    ->pluck('current_revision_id')
                    ->filter()
                    ->all();
            }

            if ($eligibleRevisionIds !== []) {
                $evaluations = Evaluation::query()
                    ->where('status', Evaluation::STATUS_SUBMITTED)
                    ->whereHas('assignment', fn (Builder $assignment) => $assignment
                        ->where('status', 'completed')
                        ->whereIn('proposal_revision_id', $eligibleRevisionIds))
                    ->with(['assignment.revision.proposal', 'responses.criterion'])
                    ->latest('submitted_at')
                    ->limit(10)
                    ->get();

                foreach ($evaluations as $evaluation) {
                    $revision = $evaluation->assignment?->revision;
                    $proposal = $revision?->proposal;
                    if (
                        ! $revision
                        || ! $proposal
                        || ! Gate::forUser($user)->allows('view', $proposal)
                        || ! Gate::forUser($user)->allows('view', $revision)
                    ) {
                        continue;
                    }

                    $entries[] = $this->formatEvaluation(
                        $proposal->title,
                        $revision->revision_number,
                        $evaluation->assignment?->status ?? 'completed',
                        $evaluation,
                        $intent,
                        $evaluation->id,
                    );
                }
            }
        }

        if ($entries === []) {
            return [];
        }

        $entries = collect($entries)->unique('_source_id')->values();
        $normalizedQuery = Str::ascii(mb_strtolower($query));
        $matching = $entries->filter(fn (array $entry) => $this->queryNamesRecord(
            $normalizedQuery,
            $entry['proposal_title']
        ));

        if ($matching->isNotEmpty()) {
            $entries = $matching;
        } elseif ($entries->count() > 1 && ! $this->requestsAll($normalizedQuery, 'evaluaciones?|revisiones?')) {
            return [];
        }

        return ['evaluations' => $entries->take(10)->values()->all()];
    }

    private function formatEvaluation(
        string $proposalTitle,
        int $revisionNumber,
        string $assignmentStatus,
        ?Evaluation $evaluation,
        AssistantIntent $intent,
        string $sourceId,
    ): array {
        $includeComments = $intent === AssistantIntent::EVALUATION_COMMENTS;
        $submitted = $evaluation?->status === Evaluation::STATUS_SUBMITTED;

        return [
            '_source_id' => $sourceId,
            'proposal_title' => $proposalTitle,
            'revision_number' => $revisionNumber,
            'assignment_status' => $assignmentStatus,
            'evaluation_status' => $evaluation?->status,
            'verdict' => $submitted ? $evaluation->verdict : null,
            'score' => $submitted ? $evaluation->calculated_score : null,
            ...($includeComments && $submitted ? [
                'comments' => $this->shortText($evaluation->general_comments, 500),
                'responses' => $evaluation->responses
                    ->take(8)
                    ->map(fn ($response) => [
                        'criterion' => $response->criterion?->name,
                        'score' => $response->score,
                        'observations' => $this->shortText($response->observations, 300),
                    ])->all(),
            ] : []),
        ];
    }

    private function administrationContext(User $user, string $query): array
    {
        if (! $user->hasRole(Role::ADMIN)) {
            return [];
        }

        $normalizedQuery = Str::ascii(mb_strtolower($query));
        $context = [];
        if (preg_match('/\b(usuarios?|personas?)\b/', $normalizedQuery)) {
            if (preg_match('/\b(activos?|activas?)\b/', $normalizedQuery)) {
                $context['users_active'] = User::query()->where('active', true)->count();
            } else {
                $context['users_total'] = User::query()->count();
            }
        }
        if (preg_match('/\binstituciones?\b/', $normalizedQuery)) {
            if (preg_match('/\b(activos?|activas?)\b/', $normalizedQuery)) {
                $context['institutions_active'] = Institution::query()->where('is_active', true)->count();
            } else {
                $context['institutions_total'] = Institution::query()->count();
            }
        }

        if ($context === []) {
            return [];
        }

        return [
            'administration' => $context,
        ];
    }

    private function projectContext(User $user, AssistantIntent $intent, string $query): array
    {
        $projects = $this->visibleProjects($user)
            ->with('proposal')
            ->latest('activated_at')
            ->limit(5)
            ->get()
            ->filter(fn (Project $project) => Gate::forUser($user)->allows('view', $project))
            ->values();

        $projects = $this->selectProjects($projects, $query);
        if ($projects->isEmpty()) {
            return [];
        }

        $context = [];
        $includeDescription = preg_match(
            '/\b(resume|resumen|describe|descripcion|detalle|detalles)\b/',
            Str::ascii(mb_strtolower($query))
        ) === 1;

        if ($intent === AssistantIntent::PROJECT_OVERVIEW || $intent === AssistantIntent::PROJECT_MILESTONES) {
            $context['projects'] = $projects->map(fn (Project $project) => [
                '_source_id' => $project->id,
                'title' => $project->title,
                'status' => $project->status,
                ...($includeDescription ? [
                    'description' => $this->shortText($project->description, 500),
                ] : []),
            ])->all();
        }

        if ($intent === AssistantIntent::PROJECT_MILESTONES) {
            $context['milestones'] = [];
            foreach ($projects as $project) {
                foreach ($project->milestones()->orderBy('target_date')->limit(8)->get() as $milestone) {
                    $context['milestones'][] = [
                        '_source_id' => $milestone->id,
                        'project_title' => $project->title,
                        'title' => $milestone->title,
                        'target_date' => $milestone->target_date?->toDateString(),
                    ];
                }
            }
        }

        if ($intent === AssistantIntent::PROJECT_TASKS || $intent === AssistantIntent::PROJECT_EVIDENCE) {
            $context[$intent === AssistantIntent::PROJECT_TASKS ? 'tasks' : 'evidences'] = [];
            foreach ($projects as $project) {
                $tasks = $project->tasks()
                    ->when(
                        ! Gate::forUser($user)->allows('manage', $project),
                        fn (Builder $builder) => $builder->where('assigned_to', $user->id)
                    )
                    ->orderBy('due_date')
                    ->limit(10)
                    ->get();

                foreach ($tasks as $task) {
                    if (! Gate::forUser($user)->allows('view', $task)) {
                        continue;
                    }

                    if ($intent === AssistantIntent::PROJECT_TASKS) {
                        if (
                            preg_match('/\b(pendientes?|por\s+hacer)\b/', Str::ascii(mb_strtolower($query)))
                            && $task->status === 'completed'
                        ) {
                            continue;
                        }

                        $context['tasks'][] = [
                            '_source_id' => $task->id,
                            'project_title' => $project->title,
                            'title' => $task->title,
                            'status' => $task->status,
                            'due_date' => $task->due_date?->toDateString(),
                            ...($includeDescription ? [
                                'description' => $this->shortText($task->description, 300),
                            ] : []),
                        ];

                        continue;
                    }

                    $evidences = $task->evidences()
                        ->with(['task', 'project'])
                        ->orderByDesc('uploaded_at')
                        ->limit(10)
                        ->get();

                    foreach ($evidences as $evidence) {
                        if (
                            count($context['evidences']) >= 10
                            || ! Gate::forUser($user)->allows('view', $evidence)
                        ) {
                            continue;
                        }

                        $context['evidences'][] = [
                            '_source_id' => $evidence->id,
                            'project_title' => $project->title,
                            'task_title' => $task->title,
                            'file_name' => $evidence->original_name,
                            'classification' => $evidence->classification,
                            'uploaded_at' => $evidence->uploaded_at?->toISOString(),
                            ...($includeDescription ? [
                                'description' => $this->shortText($evidence->description, 300),
                            ] : []),
                        ];
                    }
                }
            }
        }

        return array_filter($context, fn (array $records) => $records !== []);
    }

    private function visibleProjects(User $user): Builder
    {
        if (! $user->hasAnyRole([Role::RESEARCHER, Role::COORDINATOR, Role::STUDENT])) {
            return Project::query()->whereKey([]);
        }

        return Project::query()->where(function (Builder $visibility) use ($user) {
            $hasScope = false;
            if ($user->hasRole(Role::RESEARCHER)) {
                $visibility->whereHas('proposal', fn (Builder $proposal) => $proposal
                    ->where('researcher_id', $user->id));
                $hasScope = true;
            }

            if ($user->hasRole(Role::COORDINATOR)) {
                $method = $hasScope ? 'orWhereHas' : 'whereHas';
                $visibility->{$method}('proposal', fn (Builder $proposal) => $this->coordinatorScope
                    ->constrainProposals($proposal, $user));
                $hasScope = true;
            }

            if ($user->hasRole(Role::STUDENT)) {
                $method = $hasScope ? 'orWhereHas' : 'whereHas';
                $visibility->{$method}('memberships', fn (Builder $membership) => $membership
                    ->where('user_id', $user->id)
                    ->where('status', 'active')
                    ->whereNull('revoked_at'));
            }
        });
    }

    private function shortText(?string $text, int $limit = 500): ?string
    {
        return $text === null ? null : mb_substr($text, 0, $limit);
    }

    private function selectProposals(Collection $proposals, string $query): Collection
    {
        $normalizedQuery = Str::ascii(mb_strtolower($query));
        $matching = $proposals->filter(fn (Proposal $proposal) => $this->queryNamesRecord(
            $normalizedQuery,
            $proposal->title
        ));

        if ($matching->isNotEmpty()) {
            return $matching;
        }

        if ($proposals->count() <= 1 || $this->requestsAll($normalizedQuery, 'propuestas?')) {
            return $proposals;
        }

        return collect();
    }

    private function selectProjects(Collection $projects, string $query): Collection
    {
        $normalizedQuery = Str::ascii(mb_strtolower($query));
        $matching = $projects->filter(fn (Project $project) => $this->queryNamesRecord(
            $normalizedQuery,
            $project->title
        ));

        if ($matching->isNotEmpty()) {
            return $matching;
        }

        if ($projects->count() <= 1 || $this->requestsAll($normalizedQuery, 'proyectos?')) {
            return $projects;
        }

        return collect();
    }

    private function queryNamesRecord(string $query, ?string $title): bool
    {
        if (! $title) {
            return false;
        }

        $normalizedTitle = Str::ascii(mb_strtolower($title));

        return mb_strlen($normalizedTitle) >= 4
            && str_contains($query, $normalizedTitle);
    }

    private function requestsAll(string $query, string $entities): bool
    {
        return preg_match('/\b(todos?|todas?|mis|lista(?:r)?)\b.*\b('.$entities.')\b/', $query) === 1;
    }

    private function shrinkToLimit(array $context): array
    {
        while (strlen(json_encode(
            $context,
            JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE
        )) > self::MAX_CONTEXT_BYTES) {
            $largestKey = null;
            $largestSize = 0;
            foreach ($context as $key => $records) {
                if (! is_array($records) || ! array_is_list($records) || $records === []) {
                    continue;
                }

                $size = strlen(json_encode(
                    end($records),
                    JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE
                ));
                if ($size > $largestSize) {
                    $largestKey = $key;
                    $largestSize = $size;
                }
            }

            if ($largestKey === null) {
                break;
            }

            array_pop($context[$largestKey]);
            if ($context[$largestKey] === []) {
                unset($context[$largestKey]);
            }
        }

        return $context;
    }

    private function sources(array $context): array
    {
        $sources = [];
        foreach (['proposals', 'evaluations', 'decisions', 'projects', 'tasks', 'milestones', 'evidences'] as $type) {
            foreach ($context[$type] ?? [] as $record) {
                $sources[] = [
                    'type' => $type,
                    'title' => $record['title']
                        ?? $record['proposal_title']
                        ?? $record['file_name']
                        ?? 'Registro ResearchFlow',
                    'id' => $record['_source_id'] ?? null,
                ];
            }
        }

        return $sources;
    }

    private function stripSourceIds(array $context): array
    {
        foreach ($context as $type => $records) {
            if (is_array($records) && array_is_list($records)) {
                $context[$type] = array_map(function (array $record) {
                    unset($record['_source_id']);

                    return $record;
                }, $records);
            }
        }

        return $context;
    }
}
