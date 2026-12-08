<?php

namespace Tests\Feature;

use App\Models\CoordinatorDecision;
use App\Models\CoordinatorInstitution;
use App\Models\Evaluation;
use App\Models\EvaluationRubric;
use App\Models\Institution;
use App\Models\Project;
use App\Models\ProjectEvidence;
use App\Models\ProjectMembership;
use App\Models\ProjectTask;
use App\Models\ProjectTaskEvent;
use App\Models\Proposal;
use App\Models\ProposalRevision;
use App\Models\ProposalRevisionEvaluator;
use App\Models\Role;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Tests\TestCase;

class DashboardTest extends TestCase
{
    use RefreshDatabase;

    public function test_researcher_sees_only_own_proposals_and_projects_and_counts_update_from_database(): void
    {
        $researcher = $this->createUser(['researcher']);
        $otherResearcher = $this->createUser(['researcher']);
        $institution = $this->createInstitution();
        $coordinator = $this->createUser(['coordinator']);
        $ownProposal = $this->createProposal($researcher, $institution);
        $this->createProposal($otherResearcher, $institution);
        $ownProject = $this->createProject($ownProposal, $institution, $coordinator);
        $otherProposal = Proposal::query()->where('researcher_id', $otherResearcher->id)->firstOrFail();
        $this->createProject($otherProposal, $institution, $coordinator);
        $task = $this->createTask($ownProject, $researcher);

        $first = $this->authenticatedRequest($researcher)
            ->getJson('/api/dashboard')
            ->assertOk()
            ->assertJsonCount(1, 'data.proposals')
            ->assertJsonPath('data.proposals.0.id', $ownProposal->id)
            ->assertJsonCount(1, 'data.projects')
            ->assertJsonPath('data.projects.0.id', $ownProject->id);

        $this->assertSame(1, $this->metricValue($first->json('data.metrics'), 'researcher_pending_tasks'));

        $task->update(['status' => 'completed']);
        $second = $this->authenticatedRequest($researcher)
            ->getJson('/api/dashboard')
            ->assertOk();

        $this->assertSame(0, $this->metricValue($second->json('data.metrics'), 'researcher_pending_tasks'));
        $this->assertSame(1, $this->metricValue($second->json('data.metrics'), 'researcher_completed_tasks'));
    }

    public function test_student_dashboard_requires_active_membership_and_hides_unassigned_confidential_and_internal_evidence(): void
    {
        $student = $this->createUser(['student']);
        $otherStudent = $this->createUser(['student']);
        $researcher = $this->createUser(['researcher']);
        $coordinator = $this->createUser(['coordinator']);
        $institution = $this->createInstitution();
        $visibleProject = $this->createProject(
            $this->createProposal($researcher, $institution),
            $institution,
            $coordinator
        );
        $hiddenProject = $this->createProject(
            $this->createProposal($researcher, $institution),
            $institution,
            $coordinator
        );
        $this->addMembership($visibleProject, $student);
        $this->addMembership($visibleProject, $otherStudent);
        $this->addMembership($hiddenProject, $student, 'revoked');
        $assignedTask = $this->createTask($visibleProject, $student);
        $otherTask = $this->createTask($visibleProject, $otherStudent);
        $unassignedTask = $this->createTask($visibleProject, $researcher);
        $revokedProjectTask = $this->createTask($hiddenProject, $student);
        ProjectTaskEvent::create([
            'task_id' => $assignedTask->id,
            'actor_id' => $student->id,
            'action' => 'status_updated',
            'created_at' => now(),
        ]);
        ProjectTaskEvent::create([
            'task_id' => $otherTask->id,
            'actor_id' => $otherStudent->id,
            'action' => 'status_updated',
            'created_at' => now(),
        ]);

        $this->createEvidence($visibleProject, $assignedTask, $student, 'confidential', 'assigned-secret.pdf');
        $this->createEvidence($visibleProject, $assignedTask, $student, 'internal', 'internal-only.pdf');
        $this->createEvidence($visibleProject, $otherTask, $student, 'confidential', 'other-task-secret.pdf');
        $this->createEvidence($visibleProject, $unassignedTask, $researcher, 'public', 'public-evidence.pdf');
        $this->createEvidence($hiddenProject, $revokedProjectTask, $student, 'confidential', 'revoked-project-secret.pdf');

        $response = $this->authenticatedRequest($student)
            ->getJson('/api/dashboard')
            ->assertOk()
            ->assertJsonCount(1, 'data.projects')
            ->assertJsonPath('data.projects.0.id', $visibleProject->id)
            ->assertJsonCount(1, 'data.tasks')
            ->assertJsonPath('data.tasks.0.id', $assignedTask->id)
            ->assertJsonCount(1, 'data.activity')
            ->assertJsonPath('data.activity.0.task_title', $assignedTask->title);

        $evidences = collect($response->json('data.evidences'));
        $this->assertCount(2, $evidences);
        $this->assertEqualsCanonicalizing(
            ['assigned-secret.pdf', 'public-evidence.pdf'],
            $evidences->pluck('file_name')->all()
        );
        $this->assertSame(2, $this->metricValue($response->json('data.metrics'), 'student_evidences'));
    }

    public function test_evaluator_sees_only_current_revisions_assigned_to_them(): void
    {
        $evaluator = $this->createUser(['evaluator']);
        $otherEvaluator = $this->createUser(['evaluator']);
        $researcher = $this->createUser(['researcher']);
        $coordinator = $this->createUser(['coordinator']);
        $institution = $this->createInstitution();
        $assignedProposal = $this->createProposal($researcher, $institution, true);
        $otherProposal = $this->createProposal($researcher, $institution, true);
        $this->createAssignment($assignedProposal->currentRevision, $evaluator, $coordinator);
        $this->createAssignment($otherProposal->currentRevision, $otherEvaluator, $coordinator);
        $completedProposal = $this->createProposal($researcher, $institution, true);
        $completedAssignment = $this->createAssignment($completedProposal->currentRevision, $evaluator, $coordinator);
        $this->submitEvaluation($completedAssignment, $this->createRubric(), 'favorable');

        $response = $this->authenticatedRequest($evaluator)
            ->getJson('/api/dashboard')
            ->assertOk()
            ->assertJsonCount(2, 'data.proposals')
            ->assertJsonCount(2, 'data.assignments');

        $this->assertSame(1, $this->metricValue($response->json('data.metrics'), 'evaluator_pending'));
        $this->assertSame(1, $this->metricValue($response->json('data.metrics'), 'evaluator_submitted'));
    }

    public function test_coordinator_dashboard_is_limited_to_assigned_active_institutions(): void
    {
        $admin = $this->createUser(['admin']);
        $coordinator = $this->createUser(['coordinator']);
        $researcher = $this->createUser(['researcher']);
        $assignedInstitution = $this->createInstitution();
        $outsideInstitution = $this->createInstitution();
        CoordinatorInstitution::create([
            'coordinator_id' => $coordinator->id,
            'institution_id' => $assignedInstitution->id,
            'assigned_by' => $admin->id,
            'assigned_at' => now(),
        ]);
        $assignedProposal = $this->createProposal($researcher, $assignedInstitution, true);
        $outsideProposal = $this->createProposal($researcher, $outsideInstitution, true);
        $this->submitEvaluation(
            $this->createAssignment($assignedProposal->currentRevision, $this->createUser(['evaluator']), $coordinator),
            $this->createRubric(),
            'favorable'
        );
        $this->submitEvaluation(
            $this->createAssignment($assignedProposal->currentRevision, $this->createUser(['evaluator']), $coordinator),
            $this->createRubric(),
            'favorable'
        );
        $this->createAssignment($outsideProposal->currentRevision, $this->createUser(['evaluator']), $coordinator);

        $response = $this->authenticatedRequest($coordinator)
            ->getJson('/api/dashboard')
            ->assertOk()
            ->assertJsonCount(1, 'data.proposals')
            ->assertJsonPath('data.proposals.0.id', $assignedProposal->id)
            ->assertJsonCount(2, 'data.assignments');
        $this->assertSame(1, $this->metricValue($response->json('data.metrics'), 'coordinator_decisions'));
        $this->assertSame(0, $this->metricValue($response->json('data.metrics'), 'coordinator_pending_evaluations'));

        CoordinatorDecision::create([
            'proposal_id' => $assignedProposal->id,
            'revision_id' => $assignedProposal->current_revision_id,
            'coordinator_id' => $coordinator->id,
            'decision_number' => 1,
            'decision' => 'favorable',
            'decided_at' => now(),
        ]);

        $afterDecision = $this->authenticatedRequest($coordinator)
            ->getJson('/api/dashboard')
            ->assertOk();
        $this->assertSame(0, $this->metricValue($afterDecision->json('data.metrics'), 'coordinator_decisions'));
    }

    public function test_admin_gets_aggregate_statistics_without_confidential_academic_lists_and_multirole_lists_are_deduplicated(): void
    {
        $admin = $this->createUser(['admin']);
        $researcher = $this->createUser(['researcher']);
        $institution = $this->createInstitution();
        $proposal = $this->createProposal($researcher, $institution);

        $adminResponse = $this->authenticatedRequest($admin)
            ->getJson('/api/dashboard')
            ->assertOk()
            ->assertJsonCount(0, 'data.proposals')
            ->assertJsonCount(0, 'data.projects')
            ->assertJsonCount(0, 'data.assignments');
        $this->assertSame(1, $this->metricValue($adminResponse->json('data.metrics'), 'admin_proposals'));

        $multiRoleUser = $this->createUser(['researcher', 'evaluator']);
        $ownedProposal = $this->createProposal($multiRoleUser, $institution, true);
        $coordinator = $this->createUser(['coordinator']);
        $this->createAssignment($ownedProposal->currentRevision, $multiRoleUser, $coordinator);

        $this->authenticatedRequest($multiRoleUser)
            ->getJson('/api/dashboard')
            ->assertOk()
            ->assertJsonCount(1, 'data.proposals')
            ->assertJsonPath('data.proposals.0.id', $ownedProposal->id);

        $this->assertNotSame($proposal->id, $ownedProposal->id);
    }

    public function test_dashboard_endpoint_requires_authentication(): void
    {
        $this->getJson('/api/dashboard')->assertUnauthorized();
    }

    private function createUser(array $roles): User
    {
        $user = User::create([
            'name' => 'Dashboard '.Str::random(6),
            'email' => Str::uuid().'@example.test',
            'password_hash' => Hash::make('TestPassword123!'),
            'active' => true,
        ]);

        $user->roles()->sync(collect($roles)->map(
            fn (string $code) => Role::query()->firstOrCreate(['code' => $code])->id
        )->all());

        return $user->refresh();
    }

    private function createInstitution(): Institution
    {
        return Institution::create([
            'name' => 'Institution '.Str::random(5),
            'code' => Str::upper(Str::random(8)),
            'is_active' => true,
        ]);
    }

    private function createProposal(User $researcher, Institution $institution, bool $submitted = false): Proposal
    {
        $proposal = Proposal::create([
            'researcher_id' => $researcher->id,
            'institution_id' => $institution->id,
            'title' => 'Proposal '.Str::random(6),
            'description' => 'Dashboard test record.',
            'status' => $submitted ? 'submitted' : 'draft',
            'submitted_at' => $submitted ? now() : null,
        ]);

        $revision = ProposalRevision::create([
            'proposal_id' => $proposal->id,
            'revision_number' => 1,
            'title' => $proposal->title,
            'description' => $proposal->description,
            'status' => $submitted ? 'submitted' : 'draft',
            'submitted_at' => $submitted ? now() : null,
        ]);
        $proposal->update(['current_revision_id' => $revision->id]);

        return $proposal->refresh()->load('currentRevision');
    }

    private function createProject(Proposal $proposal, Institution $institution, User $coordinator): Project
    {
        return Project::create([
            'proposal_id' => $proposal->id,
            'source_revision_id' => $proposal->current_revision_id,
            'institution_id' => $institution->id,
            'activated_by' => $coordinator->id,
            'title' => 'Project for '.$proposal->title,
            'status' => 'active',
            'activated_at' => now(),
        ]);
    }

    private function createTask(Project $project, User $assignee): ProjectTask
    {
        return ProjectTask::create([
            'project_id' => $project->id,
            'assigned_to' => $assignee->id,
            'created_by' => $project->proposal->researcher_id,
            'title' => 'Task '.Str::random(5),
            'priority' => 'medium',
            'status' => 'todo',
        ]);
    }

    private function addMembership(Project $project, User $student, string $status = 'active'): ProjectMembership
    {
        return ProjectMembership::create([
            'project_id' => $project->id,
            'user_id' => $student->id,
            'added_by' => $project->proposal->researcher_id,
            'joined_at' => now(),
            'status' => $status,
            'revoked_at' => $status === 'revoked' ? now() : null,
        ]);
    }

    private function createEvidence(
        Project $project,
        ProjectTask $task,
        User $uploader,
        string $classification,
        string $fileName
    ): ProjectEvidence {
        return ProjectEvidence::create([
            'project_id' => $project->id,
            'task_id' => $task->id,
            'uploaded_by' => $uploader->id,
            'classification' => $classification,
            'disk' => 'local',
            'storage_path' => 'dashboard-tests/'.$fileName,
            'original_name' => $fileName,
            'mime_type' => 'application/pdf',
            'size' => 1,
            'sha256' => hash('sha256', $fileName),
            'uploaded_at' => now(),
        ]);
    }

    private function createAssignment(ProposalRevision $revision, User $evaluator, User $coordinator): ProposalRevisionEvaluator
    {
        return ProposalRevisionEvaluator::create([
            'proposal_revision_id' => $revision->id,
            'evaluator_id' => $evaluator->id,
            'status' => 'assigned',
            'assigned_by' => $coordinator->id,
            'assigned_at' => now(),
        ]);
    }

    private function createRubric(): EvaluationRubric
    {
        return EvaluationRubric::create([
            'name' => 'Dashboard rubric '.Str::random(5),
            'description' => 'Test rubric.',
            'version' => '1.0',
            'maximum_score' => 100,
            'is_active' => true,
        ]);
    }

    private function submitEvaluation(ProposalRevisionEvaluator $assignment, EvaluationRubric $rubric, string $verdict): void
    {
        $assignment->update(['status' => 'completed', 'completed_at' => now()]);
        Evaluation::create([
            'assignment_id' => $assignment->id,
            'rubric_id' => $rubric->id,
            'status' => 'submitted',
            'calculated_score' => 90,
            'suggested_verdict' => $verdict,
            'verdict' => $verdict,
            'submitted_at' => now(),
        ]);
    }

    private function metricValue(array $metrics, string $key): int
    {
        return collect($metrics)->firstWhere('key', $key)['value'];
    }

    private function authenticatedRequest(User $user): static
    {
        return $this->actingAs($user)
            ->withSession(['session_version' => (int) $user->session_version])
            ->withHeaders([
                'Accept' => 'application/json',
                'Origin' => 'http://localhost:5173',
                'Referer' => 'http://localhost:5173',
            ]);
    }
}
