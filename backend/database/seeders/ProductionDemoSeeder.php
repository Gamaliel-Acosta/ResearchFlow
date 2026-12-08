<?php

namespace Database\Seeders;

use App\Models\CoordinatorDecision;
use App\Models\CoordinatorInstitution;
use App\Models\Evaluation;
use App\Models\EvaluationResponse;
use App\Models\EvaluationRubric;
use App\Models\Institution;
use App\Models\Project;
use App\Models\ProjectMembership;
use App\Models\ProjectMilestone;
use App\Models\ProjectTask;
use App\Models\ProjectTaskEvent;
use App\Models\Proposal;
use App\Models\ProposalRevision;
use App\Models\ProposalRevisionEvaluator;
use App\Models\Role;
use App\Models\User;
use App\Services\EvaluationAssignmentService;
use App\Services\EvaluationScoringService;
use App\Services\ProjectActivationService;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use RuntimeException;

class ProductionDemoSeeder extends Seeder
{
    private const INSTITUTION_CODE = 'RF-PRODUCTION-DEMO';

    private const RUBRIC_NAME = 'Rúbrica de evaluación de propuestas de investigación';

    private const RUBRIC_VERSION = '1.0';

    private const ACCOUNTS = [
        'admin' => [
            'role' => Role::ADMIN,
            'name' => 'Demostración ResearchFlow - Administrador',
        ],
        'coordinator' => [
            'role' => Role::COORDINATOR,
            'name' => 'Demostración ResearchFlow - Coordinador',
        ],
        'researcher' => [
            'role' => Role::RESEARCHER,
            'name' => 'Demostración ResearchFlow - Investigador',
        ],
        'student' => [
            'role' => Role::STUDENT,
            'name' => 'Demostración ResearchFlow - Estudiante',
        ],
        'evaluator' => [
            'role' => Role::EVALUATOR,
            'name' => 'Demostración ResearchFlow - Evaluador 1',
        ],
        'evaluator_secondary' => [
            'role' => Role::EVALUATOR,
            'name' => 'Demostración ResearchFlow - Evaluador 2',
        ],
    ];

    public function run(): void
    {
        $this->assertAuthorized();
        $credentials = $this->validatedCredentials();

        DB::transaction(function () use ($credentials): void {
            $this->call([
                RoleSeeder::class,
                EvaluationRubricSeeder::class,
            ]);

            $users = $this->ensureUsers($credentials);
            $institution = $this->ensureInstitution();
            $this->ensureCoordinatorScope(
                $institution,
                $users['coordinator'],
                $users['admin']
            );

            $rubric = EvaluationRubric::query()
                ->where('name', self::RUBRIC_NAME)
                ->where('version', self::RUBRIC_VERSION)
                ->where('is_active', true)
                ->first();

            if (! $rubric || $rubric->criteria()->count() !== 6) {
                throw new RuntimeException(
                    'No se encontró la rúbrica activa de demostración con sus seis criterios.'
                );
            }

            foreach ($this->scenarios() as $scenario) {
                $proposal = $this->ensureProposal(
                    $scenario,
                    $users['researcher'],
                    $institution
                );

                if ($scenario['evaluation'] === null) {
                    if ($scenario['evaluators'] !== []) {
                        $this->ensureAssignments(
                            $users['coordinator'],
                            $proposal,
                            $proposal->currentRevision,
                            array_map(
                                fn (string $key): string => $users[$key]->id,
                                $scenario['evaluators']
                            )
                        );
                    }

                    continue;
                }

                $revision = $proposal->currentRevision;
                $assignmentResult = $this->ensureAssignments(
                    $users['coordinator'],
                    $proposal,
                    $revision,
                    array_map(
                        fn (string $key): string => $users[$key]->id,
                        $scenario['evaluators']
                    )
                );

                foreach ($assignmentResult['assignments'] as $assignment) {
                    $this->ensureEvaluation(
                        $assignment,
                        $rubric,
                        $scenario['scores'],
                        $scenario['evaluation'],
                        in_array($assignment->id, $assignmentResult['created_ids'], true)
                    );
                }

                if ($scenario['decision'] !== null) {
                    $this->ensureCoordinatorDecision(
                        $proposal,
                        $revision,
                        $users['coordinator'],
                        $scenario['decision']
                    );
                }

                if ($scenario['activate']) {
                    $project = $this->activateProject(
                        $users['coordinator'],
                        $proposal
                    );

                    if ($project->status === Project::STATUS_ACTIVE) {
                        $this->ensureProjectData($project, $users);
                    }
                }
            }
        });

        $this->command?->info(
            'Datos de demostración de producción creados o verificados.'
        );
    }

    private function assertAuthorized(): void
    {
        if (config('app.env') !== 'production') {
            throw new RuntimeException(
                'ProductionDemoSeeder solo puede ejecutarse con APP_ENV=production.'
            );
        }

        if (config('demo.enabled') !== true) {
            throw new RuntimeException(
                'Seeder cancelado: configure ENABLE_DEMO_SEEDING=true para autorizarlo explícitamente.'
            );
        }
    }

    private function validatedCredentials(): array
    {
        $credentials = config('demo.accounts', []);
        $missing = [];
        $emails = [];
        $passwords = [];

        foreach (self::ACCOUNTS as $key => $account) {
            $email = $credentials[$key]['email'] ?? null;
            $password = $credentials[$key]['password'] ?? null;
            $emailVariable = $this->environmentVariable($key, 'EMAIL');
            $passwordVariable = $this->environmentVariable($key, 'PASSWORD');

            if (! is_string($email) || trim($email) === '') {
                $missing[] = $emailVariable;
            }

            if (! is_string($password) || trim($password) === '') {
                $missing[] = $passwordVariable;
            }

            if (
                is_string($email)
                && filter_var($email, FILTER_VALIDATE_EMAIL)
                && preg_match('/@(?:[a-z0-9-]+\.)*example\.com$/i', $email) === 1
            ) {
                $emails[] = strtolower($email);
            } elseif (is_string($email) && trim($email) !== '') {
                throw new RuntimeException(
                    "{$emailVariable} debe ser un correo válido del dominio reservado example.com."
                );
            }

            if (is_string($password) && trim($password) !== '') {
                if (strlen($password) < 24) {
                    throw new RuntimeException(
                        "{$passwordVariable} debe contener al menos 24 caracteres."
                    );
                }

                $passwords[] = $password;
            }
        }

        if ($missing !== []) {
            throw new RuntimeException(
                'Seeder cancelado; configure todas las variables obligatorias: '
                .implode(', ', array_unique($missing)).'.'
            );
        }

        if (
            count($emails) !== count(self::ACCOUNTS)
            || count(array_unique($emails)) !== count(self::ACCOUNTS)
        ) {
            throw new RuntimeException(
                'Cada cuenta de demostración debe tener un correo distinto.'
            );
        }

        if (
            count($passwords) !== count(self::ACCOUNTS)
            || count(array_unique($passwords, SORT_STRING)) !== count(self::ACCOUNTS)
        ) {
            throw new RuntimeException(
                'Cada cuenta de demostración debe tener una contraseña distinta.'
            );
        }

        return $credentials;
    }

    private function environmentVariable(string $account, string $kind): string
    {
        $accountName = match ($account) {
            'evaluator_secondary' => 'SECONDARY_EVALUATOR',
            default => strtoupper($account),
        };

        return "DEMO_{$accountName}_{$kind}";
    }

    private function ensureUsers(array $credentials): array
    {
        if (count(Role::query()->whereIn('code', Role::CODES)->get()) !== count(Role::CODES)) {
            throw new RuntimeException(
                'No están disponibles todos los roles de la aplicación.'
            );
        }

        $users = [];

        foreach (self::ACCOUNTS as $key => $account) {
            $email = $credentials[$key]['email'];
            $password = $credentials[$key]['password'];
            $role = Role::query()->where('code', $account['role'])->firstOrFail();
            $user = User::query()->where('email', $email)->lockForUpdate()->first();

            if (! $user) {
                $user = User::query()->create([
                    'name' => $account['name'],
                    'email' => $email,
                    'password_hash' => Hash::make($password),
                    'active' => true,
                ]);
                $user->roles()->attach($role->id);
            } else {
                $roleCodes = $user->roles()
                    ->orderBy('code')
                    ->pluck('code')
                    ->all();

                if (
                    $user->name !== $account['name']
                    || ! $user->active
                    || $roleCodes !== [$account['role']]
                    || ! Hash::check($password, $user->password_hash)
                ) {
                    throw new RuntimeException(
                        "La cuenta configurada para {$account['role']} ya existe y no coincide con la cuenta de demostración esperada. No se modificó."
                    );
                }
            }

            $users[$key] = $user;
        }

        return $users;
    }

    private function ensureInstitution(): Institution
    {
        $institution = Institution::query()->firstOrCreate(
            ['code' => self::INSTITUTION_CODE],
            [
                'name' => 'Instituto de Demostración Académica ResearchFlow',
                'is_active' => true,
            ]
        );

        if (
            $institution->name !== 'Instituto de Demostración Académica ResearchFlow'
            || ! $institution->is_active
        ) {
            throw new RuntimeException(
                'La institución de demostración ya existe con datos incompatibles. No se modificó.'
            );
        }

        return $institution;
    }

    private function ensureCoordinatorScope(
        Institution $institution,
        User $coordinator,
        User $admin
    ): void {
        $assignment = CoordinatorInstitution::query()
            ->where('coordinator_id', $coordinator->id)
            ->where('institution_id', $institution->id)
            ->whereNull('revoked_at')
            ->lockForUpdate()
            ->first();

        if ($assignment) {
            return;
        }

        if (
            CoordinatorInstitution::query()
                ->where('coordinator_id', $coordinator->id)
                ->where('institution_id', $institution->id)
                ->exists()
        ) {
            throw new RuntimeException(
                'La asignación del coordinador de demostración fue revocada y no se reactivará automáticamente.'
            );
        }

        $assignment = $this->firstOrCreateWithId(
            CoordinatorInstitution::class,
            $this->demoId('coordinator-institution'),
            [
                'coordinator_id' => $coordinator->id,
                'institution_id' => $institution->id,
                'assigned_by' => $admin->id,
                'assigned_at' => now(),
            ]
        );

        if (
            $assignment->coordinator_id !== $coordinator->id
            || $assignment->institution_id !== $institution->id
            || $assignment->assigned_by !== $admin->id
        ) {
            throw new RuntimeException(
                'La asignación de demostración existente está asociada a otra institución o usuario.'
            );
        }
    }

    private function scenarios(): array
    {
        return [
            [
                'key' => 'agriculture',
                'title' => 'Sistema inteligente para detectar enfermedades en cultivos',
                'description' => 'Propuesta ficticia de visión artificial para identificar enfermedades en cultivos y apoyar decisiones agrícolas.',
                'previous_description' => 'Versión inicial ficticia de la propuesta de detección de enfermedades en cultivos.',
                'category' => 'Inteligencia artificial',
                'evaluation' => 'favorable',
                'scores' => [4, 4, 4, 4, 3, 3],
                'evaluators' => ['evaluator', 'evaluator_secondary'],
                'decision' => 'favorable',
                'activate' => true,
                'revisions' => 2,
            ],
            [
                'key' => 'environment',
                'title' => 'Plataforma IoT para monitoreo de calidad del aire',
                'description' => 'Propuesta ficticia para recopilar indicadores de calidad del aire con sensores conectados.',
                'category' => 'Internet de las cosas',
                'evaluation' => 'requires_changes',
                'scores' => [3, 3, 3, 3, 3, 2],
                'evaluators' => ['evaluator'],
                'decision' => 'requires_changes',
                'activate' => false,
                'revisions' => 1,
            ],
            [
                'key' => 'academic-management',
                'title' => 'Análisis de indicadores para la gestión académica',
                'description' => 'Propuesta ficticia de análisis de indicadores para identificar oportunidades de mejora académica.',
                'category' => 'Ingeniería de software',
                'evaluation' => null,
                'scores' => null,
                'evaluators' => ['evaluator_secondary'],
                'decision' => null,
                'activate' => false,
                'revisions' => 1,
                'pending_assignment' => true,
            ],
            [
                'key' => 'mobility',
                'title' => 'Análisis ficticio de movilidad urbana con datos abiertos',
                'description' => 'Borrador ficticio para probar el registro y edición de propuestas.',
                'category' => 'Análisis de datos',
                'evaluation' => null,
                'scores' => null,
                'evaluators' => [],
                'decision' => null,
                'activate' => false,
                'revisions' => 1,
                'draft' => true,
            ],
            [
                'key' => 'water-quality',
                'title' => 'Modelo de análisis de calidad del agua',
                'description' => 'Propuesta ficticia con dos evaluaciones para mostrar el estado previo a una decisión de coordinación.',
                'category' => 'Ciencias ambientales',
                'evaluation' => 'favorable',
                'scores' => [4, 4, 4, 4, 4, 3],
                'evaluators' => ['evaluator', 'evaluator_secondary'],
                'decision' => null,
                'activate' => false,
                'revisions' => 1,
            ],
        ];
    }

    private function ensureProposal(
        array $scenario,
        User $researcher,
        Institution $institution
    ): Proposal {
        $proposalId = $this->demoId('proposal-'.$scenario['key']);
        $submitted = ! ($scenario['draft'] ?? false);
        $proposal = $this->firstOrCreateWithId(
            Proposal::class,
            $proposalId,
            [
                'researcher_id' => $researcher->id,
                'institution_id' => $institution->id,
                'title' => $scenario['title'],
                'description' => $scenario['description'],
                'category' => $scenario['category'],
                'metadata' => [
                    'demo' => true,
                    'demo_key' => $scenario['key'],
                ],
                'status' => $submitted ? Proposal::STATUS_SUBMITTED : Proposal::STATUS_DRAFT,
                'submitted_at' => $submitted ? now() : null,
            ]
        );

        if (
            $proposal->researcher_id !== $researcher->id
            || $proposal->institution_id !== $institution->id
            || ($proposal->metadata['demo_key'] ?? null) !== $scenario['key']
        ) {
            throw new RuntimeException(
                "La propuesta de demostración {$scenario['key']} ya existe con datos incompatibles. No se modificó."
            );
        }

        $parentId = null;
        $currentRevisionId = null;

        for ($number = 1; $number <= $scenario['revisions']; $number++) {
            $revisionId = $this->demoId(
                'revision-'.$scenario['key'].'-'.$number
            );
            $isCurrent = $number === $scenario['revisions'];
            $title = $scenario['title'];
            $description = $number === 1 && isset($scenario['previous_description'])
                ? $scenario['previous_description']
                : $scenario['description'];
            $revision = $this->firstOrCreateWithId(
                ProposalRevision::class,
                $revisionId,
                [
                    'proposal_id' => $proposal->id,
                    'parent_revision_id' => $parentId,
                    'revision_number' => $number,
                    'title' => $title,
                    'description' => $description,
                    'category' => $scenario['category'],
                    'metadata' => [
                        'demo' => true,
                        'demo_key' => $scenario['key'],
                        'revision' => $number,
                    ],
                    'status' => $submitted
                        ? ProposalRevision::STATUS_SUBMITTED
                        : ProposalRevision::STATUS_DRAFT,
                    'submitted_at' => $submitted ? now() : null,
                ]
            );

            if (
                $revision->proposal_id !== $proposal->id
                || (int) $revision->revision_number !== $number
                || $revision->parent_revision_id !== $parentId
            ) {
                throw new RuntimeException(
                    "El historial de la propuesta {$scenario['key']} ya existe con datos incompatibles. No se modificó."
                );
            }

            $parentId = $revision->id;
            if ($isCurrent) {
                $currentRevisionId = $revision->id;
            }
        }

        if (
            $proposal->current_revision_id !== null
            && $proposal->current_revision_id !== $currentRevisionId
        ) {
            throw new RuntimeException(
                "La propuesta {$scenario['key']} tiene otra revisión vigente. No se modificó."
            );
        }

        if ($proposal->current_revision_id === null) {
            $proposal->current_revision_id = $currentRevisionId;
            $proposal->save();
        }

        return $proposal->fresh(['currentRevision']);
    }

    private function ensureAssignments(
        User $coordinator,
        Proposal $proposal,
        ProposalRevision $revision,
        array $evaluatorIds
    ): array {
        if ($evaluatorIds === []) {
            return ['assignments' => collect(), 'created_ids' => []];
        }

        $existing = ProposalRevisionEvaluator::query()
            ->where('proposal_revision_id', $revision->id)
            ->whereIn('evaluator_id', $evaluatorIds)
            ->get()
            ->keyBy('evaluator_id');
        $missing = array_values(array_filter(
            $evaluatorIds,
            fn (string $id): bool => ! $existing->has($id)
        ));

        $createdIds = [];
        if ($missing !== []) {
            $createdIds = app(EvaluationAssignmentService::class)->assign(
                $coordinator,
                $proposal,
                $revision,
                $missing
            )->pluck('id')->all();
        }

        $assignments = ProposalRevisionEvaluator::query()
            ->where('proposal_revision_id', $revision->id)
            ->whereIn('evaluator_id', $evaluatorIds)
            ->where('status', '!=', 'cancelled')
            ->orderBy('assigned_at')
            ->get()
            ->unique('evaluator_id')
            ->values();

        return [
            'assignments' => $assignments,
            'created_ids' => $createdIds,
        ];
    }

    private function ensureEvaluation(
        ProposalRevisionEvaluator $assignment,
        EvaluationRubric $rubric,
        array $scores,
        string $verdict,
        bool $createdAssignment
    ): void {
        $existing = Evaluation::query()
            ->where('assignment_id', $assignment->id)
            ->first();

        if ($existing) {
            if (
                $existing->status !== Evaluation::STATUS_SUBMITTED
                || $assignment->status !== 'completed'
                || $existing->responses()->count() !== 6
            ) {
                throw new RuntimeException(
                    'Una evaluación de demostración existente está incompleta. No se modificó.'
                );
            }

            return;
        }

        if (! $createdAssignment) {
            throw new RuntimeException(
                'La asignación existente no tiene evaluación. No se generó una evaluación sobre una asignación preexistente.'
            );
        }

        $criteria = $rubric->criteria()->get();
        $responses = [];

        foreach ($criteria as $index => $criterion) {
            $score = (int) $scores[$index];
            $responses[] = [
                'criterion_id' => $criterion->id,
                'score' => $score,
                'observations' => $score <= 2
                    ? 'Observación ficticia: ampliar y justificar este apartado.'
                    : 'Observación ficticia: el criterio cumple satisfactoriamente.',
            ];
        }

        $calculation = app(EvaluationScoringService::class)
            ->calculate($rubric, $responses);

        if ($calculation['suggested_verdict'] !== $verdict) {
            throw new RuntimeException(
                'La puntuación de demostración no coincide con el veredicto configurado.'
            );
        }

        $evaluation = $this->firstOrCreateWithId(
            Evaluation::class,
            $this->demoId('evaluation-'.$assignment->id),
            [
                'assignment_id' => $assignment->id,
                'rubric_id' => $rubric->id,
                'status' => Evaluation::STATUS_SUBMITTED,
                'calculated_score' => $calculation['calculated_score'],
                'suggested_verdict' => $calculation['suggested_verdict'],
                'verdict' => $verdict,
                'verdict_justification' => 'Resultado ficticio para demostrar el flujo de evaluación.',
                'general_comments' => 'Evaluación de demostración; comentarios ficticios para pruebas funcionales.',
                'submitted_at' => now(),
            ]
        );

        if (
            $evaluation->assignment_id !== $assignment->id
            || $evaluation->rubric_id !== $rubric->id
        ) {
            throw new RuntimeException(
                'La evaluación de demostración ya existe asociada a otra asignación o rúbrica.'
            );
        }

        foreach ($responses as $response) {
            EvaluationResponse::query()->firstOrCreate(
                [
                    'evaluation_id' => $evaluation->id,
                    'criterion_id' => $response['criterion_id'],
                ],
                [
                    'id' => $this->demoId(
                        'response-'.$evaluation->id.'-'.$response['criterion_id']
                    ),
                    'score' => $response['score'],
                    'observations' => $response['observations'],
                ]
            );
        }

        $assignment->update([
            'status' => 'completed',
            'completed_at' => $evaluation->submitted_at,
        ]);
    }

    private function ensureCoordinatorDecision(
        Proposal $proposal,
        ProposalRevision $revision,
        User $coordinator,
        string $decision
    ): void {
        CoordinatorDecision::query()->firstOrCreate(
            [
                'proposal_id' => $proposal->id,
                'revision_id' => $revision->id,
                'decision_number' => 1,
            ],
            [
                'id' => $this->demoId('decision-'.$proposal->id),
                'coordinator_id' => $coordinator->id,
                'decision' => $decision,
                'observations' => 'Decisión ficticia de demostración del flujo académico.',
                'decided_at' => now(),
            ]
        );
    }

    private function activateProject(User $coordinator, Proposal $proposal): Project
    {
        $existing = Project::query()
            ->where('proposal_id', $proposal->id)
            ->first();

        if ($existing) {
            if (
                $existing->source_revision_id !== $proposal->current_revision_id
                || $existing->institution_id !== $proposal->institution_id
            ) {
                throw new RuntimeException(
                    'El proyecto de demostración existente no coincide con su propuesta. No se modificó.'
                );
            }

            return $existing;
        }

        return app(ProjectActivationService::class)->activate(
            $coordinator,
            $proposal->fresh(['currentRevision'])
        );
    }

    private function ensureProjectData(Project $project, array $users): void
    {
        $researcher = $users['researcher'];
        $student = $users['student'];
        $this->ensureMembership($project, $researcher, $researcher);
        $this->ensureMembership($project, $student, $researcher);

        $milestones = [
            [
                'key' => 'planning',
                'title' => 'Planeación y análisis',
                'description' => 'Hito ficticio de revisión de antecedentes y planificación.',
                'days' => 15,
            ],
            [
                'key' => 'validation',
                'title' => 'Pruebas y validación',
                'description' => 'Hito ficticio para validar resultados y documentar el prototipo.',
                'days' => 45,
            ],
        ];

        foreach ($milestones as $milestoneData) {
            $milestone = $this->firstOrCreateWithId(
                ProjectMilestone::class,
                $this->demoId('milestone-'.$project->id.'-'.$milestoneData['key']),
                [
                    'project_id' => $project->id,
                    'created_by' => $researcher->id,
                    'title' => $milestoneData['title'],
                    'description' => $milestoneData['description'],
                    'target_date' => now()->addDays($milestoneData['days'])->toDateString(),
                ]
            );

            if ($milestone->project_id !== $project->id) {
                throw new RuntimeException(
                    'El hito de demostración existente está asociado a otro proyecto.'
                );
            }

            $tasks = [
                [
                    'key' => 'research',
                    'title' => 'Recopilar antecedentes ficticios',
                    'description' => 'Tarea de demostración para probar el seguimiento de avance.',
                    'assigned_to' => $student,
                    'status' => 'completed',
                    'priority' => 'medium',
                ],
                [
                    'key' => 'prototype',
                    'title' => 'Preparar entregable técnico ficticio',
                    'description' => 'Tarea de demostración en progreso, sin archivos reales.',
                    'assigned_to' => $student,
                    'status' => 'in_progress',
                    'priority' => 'high',
                ],
                [
                    'key' => 'review',
                    'title' => 'Revisar resultados ficticios',
                    'description' => 'Tarea de demostración para probar el estado de revisión.',
                    'assigned_to' => $researcher,
                    'status' => 'in_review',
                    'priority' => 'medium',
                ],
            ];

            foreach ($tasks as $taskData) {
                $task = $this->firstOrCreateWithId(
                    ProjectTask::class,
                    $this->demoId(
                        'task-'.$project->id.'-'.$milestoneData['key'].'-'.$taskData['key']
                    ),
                    [
                        'project_id' => $project->id,
                        'milestone_id' => $milestone->id,
                        'assigned_to' => $taskData['assigned_to']->id,
                        'created_by' => $researcher->id,
                        'title' => $taskData['title'],
                        'description' => $taskData['description'],
                        'priority' => $taskData['priority'],
                        'status' => $taskData['status'],
                        'due_date' => now()->addDays(20)->toDateString(),
                    ]
                );

                if (
                    $task->project_id !== $project->id
                    || $task->milestone_id !== $milestone->id
                ) {
                    throw new RuntimeException(
                        'La tarea de demostración existente está asociada a otro proyecto o hito.'
                    );
                }

                $event = $this->firstOrCreateWithId(
                    ProjectTaskEvent::class,
                    $this->demoId('task-event-'.$task->id),
                    [
                        'task_id' => $task->id,
                        'actor_id' => $researcher->id,
                        'action' => 'status_changed',
                        'changes' => [
                            'status' => ['from' => 'todo', 'to' => $taskData['status']],
                            'demo' => true,
                        ],
                        'created_at' => now(),
                    ]
                );

                if ($event->task_id !== $task->id) {
                    throw new RuntimeException(
                        'La actividad de demostración existente está asociada a otra tarea.'
                    );
                }
            }
        }
    }

    private function ensureMembership(
        Project $project,
        User $member,
        User $addedBy
    ): void {
        $membership = $this->firstOrCreateWithId(
            ProjectMembership::class,
            $this->demoId('membership-'.$project->id.'-'.$member->id),
            [
                'project_id' => $project->id,
                'user_id' => $member->id,
                'added_by' => $addedBy->id,
                'joined_at' => now(),
                'status' => 'active',
            ]
        );

        if (
            $membership->project_id !== $project->id
            || $membership->user_id !== $member->id
        ) {
            throw new RuntimeException(
                'La membresía de demostración existente está asociada a otro usuario o proyecto.'
            );
        }
    }

    private function firstOrCreateWithId(
        string $modelClass,
        string $id,
        array $attributes
    ): Model {
        $existing = $modelClass::query()->find($id);

        if ($existing) {
            return $existing;
        }

        $model = new $modelClass;
        $model->forceFill(['id' => $id, ...$attributes]);
        $model->save();

        return $model;
    }

    private function demoId(string $key): string
    {
        $hex = substr(sha1('researchflow-production-demo:'.$key), 0, 32);
        $hex[12] = '5';
        $hex[16] = dechex((hexdec($hex[16]) & 0x03) | 0x08);

        return sprintf(
            '%s-%s-%s-%s-%s',
            substr($hex, 0, 8),
            substr($hex, 8, 4),
            substr($hex, 12, 4),
            substr($hex, 16, 4),
            substr($hex, 20, 12)
        );
    }
}
