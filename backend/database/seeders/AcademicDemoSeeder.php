<?php

namespace Database\Seeders;

use App\Models\CoordinatorDecision;
use App\Models\CoordinatorInstitution;
use App\Models\Evaluation;
use App\Models\EvaluationCriterion;
use App\Models\EvaluationResponse;
use App\Models\EvaluationRubric;
use App\Models\Institution;
use App\Models\Project;
use App\Models\ProjectEvidence;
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
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use RuntimeException;

class AcademicDemoSeeder extends Seeder
{
    private const INSTITUTION_CODE = 'RF-DEMO-2026';

    private const RUBRIC_NAME = 'Rúbrica de evaluación de propuestas de investigación';

    private const RUBRIC_VERSION = '1.0';

    public function run(): void
    {
        if (! app()->environment(['local', 'testing'])) {
            throw new RuntimeException(
                'Los datos académicos de demostración solo pueden crearse en local o testing.'
            );
        }

        DB::transaction(function (): void {
            $users = $this->getRequiredUsers();

            $institution = Institution::query()->firstOrCreate(
                ['code' => self::INSTITUTION_CODE],
                [
                    'name' => 'Instituto de Innovación e Investigación del Norte',
                    'is_active' => true,
                ]
            );

            if (! $institution->is_active) {
                throw new RuntimeException(
                    'La institución de demostración existe, pero está inactiva. No se modificó.'
                );
            }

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

            if (! $rubric) {
                throw new RuntimeException(
                    'No se encontró la rúbrica activa esperada. Ejecuta EvaluationRubricSeeder primero.'
                );
            }

            $criteria = $rubric->criteria()->get();

            if (
                $criteria->count() !== 6 ||
                (int) round((float) $criteria->sum('weight')) !== 100
            ) {
                throw new RuntimeException(
                    'La rúbrica debe tener seis criterios y un peso total de 100.'
                );
            }

            $scenarios = [
                [
                    'key' => 'agriculture',
                    'title' => 'Sistema inteligente para detectar enfermedades en cultivos',
                    'description' => 'Desarrollo de un sistema que utilice visión artificial para identificar enfermedades en cultivos y apoyar la toma de decisiones agrícolas.',
                    'category' => 'Inteligencia artificial',
                    'evaluation' => 'favorable',
                    'scores' => [4, 4, 4, 4, 3, 3],
                    'evaluators' => [
                        $users['evaluator']->id,
                        $users['evaluator2']->id,
                    ],
                    'decision' => 'favorable',
                    'activate' => true,
                ],
                [
                    'key' => 'environment',
                    'title' => 'Plataforma IoT para monitoreo de calidad del aire',
                    'description' => 'Implementación de sensores conectados para recopilar y analizar indicadores de calidad del aire en zonas urbanas.',
                    'category' => 'Internet de las cosas',
                    'evaluation' => 'favorable',
                    'scores' => [4, 4, 3, 4, 4, 3],
                    'evaluators' => [
                        $users['evaluator']->id,
                        $users['evaluator2']->id,
                    ],
                    'decision' => 'favorable',
                    'activate' => true,
                ],
                [
                    'key' => 'academic-management',
                    'title' => 'Sistema de análisis para mejorar la gestión académica',
                    'description' => 'Propuesta de una herramienta para analizar indicadores académicos y detectar oportunidades de mejora en los procesos escolares.',
                    'category' => 'Ingeniería de software',
                    'evaluation' => 'requires_changes',
                    'scores' => [3, 3, 3, 3, 3, 2],
                    'evaluators' => [
                        $users['evaluator']->id,
                    ],
                    'decision' => 'requires_changes',
                    'activate' => false,
                ],
                [
                    'key' => 'mobility',
                    'title' => 'Análisis de movilidad urbana mediante datos abiertos',
                    'description' => 'Investigación sobre el uso de datos abiertos para identificar patrones de movilidad y proponer mejoras en el transporte urbano.',
                    'category' => 'Análisis de datos',
                    'evaluation' => null,
                    'scores' => null,
                    'evaluators' => [],
                    'decision' => null,
                    'activate' => false,
                ],
            ];

            foreach ($scenarios as $scenario) {
                $proposal = $this->createProposal(
                    $scenario,
                    $users['researcher'],
                    $institution
                );

                if ($scenario['evaluation'] === null) {
                    continue;
                }

                $revision = $proposal->currentRevision;

                $assignments = $this->ensureAssignments(
                    $users['coordinator'],
                    $proposal,
                    $revision,
                    $scenario['evaluators']
                );

                foreach ($assignments as $assignment) {
                    $this->ensureEvaluation(
                        $assignment,
                        $rubric,
                        $criteria,
                        $scenario['scores'],
                        $scenario['evaluation']
                    );
                }

                $this->ensureCoordinatorDecision(
                    $proposal,
                    $revision,
                    $users['coordinator'],
                    $scenario['decision']
                );

                if ($scenario['activate']) {
                    $this->activateProject(
                        $users['coordinator'],
                        $proposal
                    );
                }
            }

            $projects = Project::query()
                ->where('institution_id', $institution->id)
                ->where('status', Project::STATUS_ACTIVE)
                ->with('proposal')
                ->get();

            foreach ($projects as $project) {
                $this->createProjectData($project, $users);
            }
        });

        $this->command?->info(
            'Datos académicos de demostración creados o verificados correctamente.'
        );
    }

    private function getRequiredUsers(): array
    {
        $definitions = [
            'admin' => ['admin@researchflow.local', 'admin'],
            'researcher' => ['gamaar631@gmail.com', 'researcher'],
            'student' => ['estudiante@prueba.com', 'student'],
            'coordinator' => ['coordinador@prueba.com', 'coordinator'],
            'evaluator' => ['evaluador@prueba.com', 'evaluator'],
            'evaluator2' => ['evaluador2@researchflow.local', 'evaluator'],
        ];

        $users = [];

        foreach ($definitions as $key => [$email, $role]) {
            $user = User::query()
                ->where('email', $email)
                ->first();

            if (! $user || ! $user->active || ! $user->hasRole($role)) {
                throw new RuntimeException(
                    "No se encontró una cuenta activa válida para {$email} con rol {$role}."
                );
            }

            $users[$key] = $user;
        }

        return $users;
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
            ->first();

        if ($assignment) {
            return;
        }

        CoordinatorInstitution::query()->create([
            'id' => $this->demoId('coordinator-institution'),
            'coordinator_id' => $coordinator->id,
            'institution_id' => $institution->id,
            'assigned_by' => $admin->id,
            'assigned_at' => now(),
        ]);
    }

    private function createProposal(
        array $scenario,
        User $researcher,
        Institution $institution
    ): Proposal {
        $proposalId = $this->demoId('proposal-'.$scenario['key']);
        $revisionId = $this->demoId('revision-'.$scenario['key']);

        $submitted = $scenario['evaluation'] !== null;

        $proposal = Proposal::query()->firstOrCreate(
            ['id' => $proposalId],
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
                'status' => $submitted
                    ? Proposal::STATUS_SUBMITTED
                    : Proposal::STATUS_DRAFT,
                'submitted_at' => $submitted ? now() : null,
            ]
        );

        $revision = ProposalRevision::query()->firstOrCreate(
            ['id' => $revisionId],
            [
                'proposal_id' => $proposal->id,
                'parent_revision_id' => null,
                'revision_number' => 1,
                'title' => $scenario['title'],
                'description' => $scenario['description'],
                'category' => $scenario['category'],
                'metadata' => [
                    'demo' => true,
                    'demo_key' => $scenario['key'],
                ],
                'status' => $submitted
                    ? ProposalRevision::STATUS_SUBMITTED
                    : ProposalRevision::STATUS_DRAFT,
                'submitted_at' => $submitted ? now() : null,
            ]
        );

        if ($revision->proposal_id !== $proposal->id) {
            throw new RuntimeException(
                "La revisión de demostración {$scenario['key']} pertenece a otra propuesta."
            );
        }

        if (
            $proposal->current_revision_id !== null &&
            $proposal->current_revision_id !== $revision->id
        ) {
            throw new RuntimeException(
                "La propuesta {$scenario['key']} ya tiene otra revisión vigente. No se modificó."
            );
        }

        if ($proposal->current_revision_id === null) {
            $proposal->current_revision_id = $revision->id;
            $proposal->save();
        }

        return $proposal->fresh(['currentRevision']);
    }

    private function ensureAssignments(
        User $coordinator,
        Proposal $proposal,
        ProposalRevision $revision,
        array $evaluatorIds
    ): \Illuminate\Support\Collection {
        $existing = ProposalRevisionEvaluator::query()
            ->where('proposal_revision_id', $revision->id)
            ->whereIn('evaluator_id', $evaluatorIds)
            ->get()
            ->keyBy('evaluator_id');

        $missing = array_values(array_filter(
            $evaluatorIds,
            fn (string $id): bool => ! $existing->has($id)
        ));

        if ($missing !== []) {
            app(EvaluationAssignmentService::class)->assign(
                $coordinator,
                $proposal,
                $revision,
                $missing
            );
        }

        return ProposalRevisionEvaluator::query()
            ->where('proposal_revision_id', $revision->id)
            ->whereIn('evaluator_id', $evaluatorIds)
            ->get();
    }

    private function ensureEvaluation(
        ProposalRevisionEvaluator $assignment,
        EvaluationRubric $rubric,
        \Illuminate\Support\Collection $criteria,
        array $scores,
        string $verdict
    ): void {
        if (Evaluation::query()->where('assignment_id', $assignment->id)->exists()) {
            $evaluation = Evaluation::query()
                ->where('assignment_id', $assignment->id)
                ->firstOrFail();

            if ($evaluation->status !== Evaluation::STATUS_SUBMITTED) {
                throw new RuntimeException(
                    'Existe una evaluación de demostración sin enviar. No se modificó.'
                );
            }

            if ($assignment->status !== 'completed') {
                $assignment->update([
                    'status' => 'completed',
                    'completed_at' => $evaluation->submitted_at ?? now(),
                ]);
            }

            return;
        }

        $responses = [];

        foreach ($criteria as $index => $criterion) {
            $score = (int) $scores[$index];

            $responses[] = [
                'criterion_id' => $criterion->id,
                'score' => $score,
                'observations' => $score <= 2
                    ? 'Se requiere ampliar y justificar este apartado de la propuesta.'
                    : 'El criterio cumple satisfactoriamente con lo esperado.',
            ];
        }

        $calculation = app(EvaluationScoringService::class)
            ->calculate($rubric, $responses);

        if ($calculation['suggested_verdict'] !== $verdict) {
            throw new RuntimeException(
                'La puntuación calculada no coincide con el resultado esperado del escenario.'
            );
        }

        $evaluation = Evaluation::query()->create([
            'id' => $this->demoId('evaluation-'.$assignment->id),
            'assignment_id' => $assignment->id,
            'rubric_id' => $rubric->id,
            'status' => Evaluation::STATUS_SUBMITTED,
            'calculated_score' => $calculation['calculated_score'],
            'suggested_verdict' => $calculation['suggested_verdict'],
            'verdict' => $verdict,
            'verdict_justification' => 'Resultado de evaluación para pruebas funcionales de ResearchFlow.',
            'general_comments' => 'Evaluación de demostración. Los comentarios permiten probar la consulta de resultados.',
            'submitted_at' => now(),
        ]);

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
                'observations' => 'Decisión de demostración para validar el flujo de coordinación académica.',
                'decided_at' => now(),
            ]
        );
    }

    private function activateProject(
        User $coordinator,
        Proposal $proposal
    ): Project {
        $existing = Project::query()
            ->where('proposal_id', $proposal->id)
            ->first();

        if ($existing) {
            return $existing;
        }

        return app(ProjectActivationService::class)->activate(
            $coordinator,
            $proposal->fresh(['currentRevision'])
        );
    }

    private function createProjectData(
        Project $project,
        array $users
    ): void {
        $researcher = $users['researcher'];
        $student = $users['student'];

        $this->ensureMembership($project, $researcher, $researcher);
        $this->ensureMembership($project, $student, $researcher);

        $milestones = [
            [
                'key' => 'planning',
                'title' => 'Planeación y análisis',
                'description' => 'Definición de requerimientos, revisión de antecedentes y planificación.',
                'days' => 15,
            ],
            [
                'key' => 'development',
                'title' => 'Desarrollo del prototipo',
                'description' => 'Construcción e integración de los componentes principales.',
                'days' => 45,
            ],
            [
                'key' => 'validation',
                'title' => 'Pruebas y validación',
                'description' => 'Ejecución de pruebas, documentación y validación de resultados.',
                'days' => 75,
            ],
        ];

        foreach ($milestones as $milestoneData) {
            $milestone = ProjectMilestone::query()->firstOrCreate(
                ['id' => $this->demoId('milestone-'.$project->id.'-'.$milestoneData['key'])],
                [
                    'project_id' => $project->id,
                    'created_by' => $researcher->id,
                    'title' => $milestoneData['title'],
                    'description' => $milestoneData['description'],
                    'target_date' => now()->addDays($milestoneData['days'])->toDateString(),
                ]
            );

            $this->createTasksForMilestone(
                $project,
                $milestone,
                $researcher,
                $student,
                $milestoneData['key']
            );
        }
    }

    private function ensureMembership(
        Project $project,
        User $member,
        User $addedBy
    ): void {
        $membership = ProjectMembership::query()
            ->where('project_id', $project->id)
            ->where('user_id', $member->id)
            ->where('status', 'active')
            ->whereNull('revoked_at')
            ->first();

        if ($membership) {
            return;
        }

        ProjectMembership::query()->create([
            'id' => $this->demoId('membership-'.$project->id.'-'.$member->id),
            'project_id' => $project->id,
            'user_id' => $member->id,
            'added_by' => $addedBy->id,
            'joined_at' => now(),
            'status' => 'active',
        ]);
    }

    private function createTasksForMilestone(
        Project $project,
        ProjectMilestone $milestone,
        User $researcher,
        User $student,
        string $milestoneKey
    ): void {
        $tasks = [
            [
                'key' => 'research',
                'title' => 'Recopilar información y antecedentes',
                'description' => 'Reunir información relevante y documentar las fuentes consultadas.',
                'assigned_to' => $student,
                'status' => 'completed',
                'priority' => 'medium',
            ],
            [
                'key' => 'implementation',
                'title' => 'Preparar entregable técnico',
                'description' => 'Desarrollar y documentar el componente correspondiente al hito.',
                'assigned_to' => $student,
                'status' => 'in_progress',
                'priority' => 'high',
            ],
            [
                'key' => 'review',
                'title' => 'Revisar y validar resultados',
                'description' => 'Verificar el resultado del trabajo y registrar observaciones.',
                'assigned_to' => $researcher,
                'status' => 'in_review',
                'priority' => 'medium',
            ],
        ];

        foreach ($tasks as $taskData) {
            $taskId = $this->demoId(
                'task-'.$project->id.'-'.$milestoneKey.'-'.$taskData['key']
            );

            $task = ProjectTask::query()->firstOrCreate(
                ['id' => $taskId],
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

            $this->ensureTaskEvent(
                $task,
                $researcher,
                $taskData['status']
            );

            $this->ensureEvidence(
                $project,
                $task,
                $taskData['assigned_to'],
                $researcher,
                $taskData['key']
            );
        }
    }

    private function ensureTaskEvent(
        ProjectTask $task,
        User $actor,
        string $status
    ): void {
        $eventId = $this->demoId('task-event-'.$task->id);

        ProjectTaskEvent::query()->firstOrCreate(
            ['id' => $eventId],
            [
                'task_id' => $task->id,
                'actor_id' => $actor->id,
                'action' => 'status_changed',
                'changes' => [
                    'status' => [
                        'from' => 'todo',
                        'to' => $status,
                    ],
                    'demo' => true,
                ],
                'created_at' => now(),
            ]
        );
    }

    private function ensureEvidence(
        Project $project,
        ProjectTask $task,
        User $uploader,
        User $researcher,
        string $taskKey
    ): void {
        $classification = $uploader->hasRole('student')
            ? 'confidential'
            : ($taskKey === 'review' ? 'internal' : 'public');

        $evidenceId = $this->demoId('evidence-'.$task->id);

        $relativePath = 'project-evidence/'.$project->id
            .'/demo-'.$taskKey.'-'.$evidenceId.'.txt';

        $content = implode("\n", [
            'RESEARCHFLOW - EVIDENCIA DE DEMOSTRACIÓN',
            'Proyecto: '.$project->title,
            'Tarea: '.$task->title,
            'Clasificación: '.$classification,
            'Usuario responsable: '.$uploader->email,
            'Este archivo es información ficticia para pruebas funcionales.',
        ]);

        $disk = Storage::disk('local');

        if (! $disk->exists($relativePath)) {
            if (! $disk->put($relativePath, $content)) {
                throw new RuntimeException(
                    'No se pudo crear el archivo de evidencia: '.$relativePath
                );
            }
        }

        $actualContent = $disk->get($relativePath);

        ProjectEvidence::query()->firstOrCreate(
            ['id' => $evidenceId],
            [
                'project_id' => $project->id,
                'task_id' => $task->id,
                'uploaded_by' => $uploader->id,
                'classification' => $classification,
                'disk' => 'local',
                'storage_path' => $relativePath,
                'original_name' => 'evidencia-'.$taskKey.'.txt',
                'mime_type' => 'text/plain',
                'size' => strlen($actualContent),
                'sha256' => hash('sha256', $actualContent),
                'description' => 'Archivo ficticio creado por AcademicDemoSeeder para pruebas.',
                'uploaded_at' => now(),
            ]
        );
    }

    private function demoId(string $key): string
    {
        $hex = substr(
            sha1('researchflow-academic-demo:'.$key),
            0,
            32
        );

        // UUID versión 5 y variante RFC 4122.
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
