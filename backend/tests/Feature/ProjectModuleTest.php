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
use App\Models\Proposal;
use App\Models\ProposalRevision;
use App\Models\ProposalRevisionEvaluator;
use App\Models\Role;
use App\Models\User;
use Database\Seeders\EvaluationRubricSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Tests\TestCase;

class ProjectModuleTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        config(['sanctum.stateful' => ['localhost:5173']]);
        $this->seed(EvaluationRubricSeeder::class);
    }

    public function test_br01_activation_requires_current_revision_two_distinct_favorable_evaluators_and_latest_favorable_decision(): void
    {
        [$admin, $coordinator, $institution] = $this->createCoordinatorScope();
        $researcher = $this->createUser(['researcher']);
        $proposal = $this->createSubmittedProposal($researcher, $institution);
        $revision = $proposal->currentRevision;

        $this->authenticatedRequest($coordinator)
            ->postJson("/api/proposals/{$proposal->id}/activate")
            ->assertUnprocessable();
        $this->assertDatabaseCount('projects', 0);

        $evaluatorOne = $this->createUser(['evaluator']);
        $evaluatorTwo = $this->createUser(['evaluator']);
        $this->createSubmittedEvaluation(
            $this->createAssignment($revision, $evaluatorOne, $coordinator),
            'favorable'
        );
        $this->createSubmittedEvaluation(
            $this->createAssignment($revision, $evaluatorTwo, $coordinator),
            'favorable'
        );

        $this->recordDecision($proposal, $revision, $coordinator, 'unfavorable', 1);
        $this->authenticatedRequest($coordinator)
            ->postJson("/api/proposals/{$proposal->id}/activate")
            ->assertUnprocessable();

        $this->recordDecision($proposal, $revision, $coordinator, 'favorable', 2);
        $response = $this->authenticatedRequest($coordinator)
            ->postJson("/api/proposals/{$proposal->id}/activate")
            ->assertCreated()
            ->assertJsonPath('data.proposal_id', $proposal->id)
            ->assertJsonPath('data.source_revision_id', $revision->id)
            ->assertJsonPath('data.institution_id', $institution->id)
            ->assertJsonPath('data.activated_by', $coordinator->id);

        $this->assertDatabaseHas('projects', [
            'id' => $response->json('data.id'),
            'proposal_id' => $proposal->id,
            'source_revision_id' => $revision->id,
            'institution_id' => $institution->id,
            'activated_by' => $coordinator->id,
        ]);
        $this->authenticatedRequest($coordinator)
            ->postJson("/api/proposals/{$proposal->id}/activate")
            ->assertStatus(409);

        $outsideCoordinator = $this->createUser(['coordinator']);
        $this->authenticatedRequest($outsideCoordinator)
            ->postJson("/api/proposals/{$proposal->id}/activate")
            ->assertForbidden();
        $this->assertSame(1, Project::query()->count());
        $this->assertNotNull($admin->id);
    }

    public function test_membership_revocation_immediately_removes_project_and_confidential_evidence_access(): void
    {
        Storage::fake('local');
        [, $coordinator, $researcher, $project] = $this->createProjectFixture();
        $student = $this->createUser(['student']);
        $member = $this->addMember($researcher, $project, $student);
        $task = $this->createTask($researcher, $project, $student);

        $upload = $this->authenticatedRequest($student)
            ->post("/api/projects/{$project->id}/tasks/{$task->id}/evidences", [
                'file' => UploadedFile::fake()->createWithContent('evidence.txt', 'Evidence'),
                'description' => 'Evidencia de prueba',
                'classification' => 'confidential',
            ])
            ->assertCreated();
        $evidenceId = $upload->json('data.id');
        $evidence = ProjectEvidence::query()->findOrFail($evidenceId);
        Storage::disk('local')->assertExists($evidence->storage_path);

        $this->authenticatedRequest($student)
            ->get("/api/evidences/{$evidenceId}/download")
            ->assertOk();

        $this->authenticatedRequest($researcher)
            ->deleteJson("/api/projects/{$project->id}/members/{$member->id}")
            ->assertOk();

        $this->authenticatedRequest($student)
            ->getJson("/api/projects/{$project->id}")
            ->assertForbidden();
        $this->authenticatedRequest($student)
            ->get("/api/evidences/{$evidenceId}/download")
            ->assertForbidden();
        $this->assertDatabaseHas('project_memberships', [
            'id' => $member->id,
            'status' => 'revoked',
            'revoked_by' => $researcher->id,
        ]);
        $this->assertSame(1, $coordinator->coordinatorInstitutionAssignments()->count());
    }

    public function test_confidential_evidence_requires_active_membership_and_task_assignment_and_has_no_public_url(): void
    {
        Storage::fake('local');
        [, , $researcher, $project] = $this->createProjectFixture();
        $assignedStudent = $this->createUser(['student']);
        $otherStudent = $this->createUser(['student']);
        $this->addMember($researcher, $project, $assignedStudent);
        $this->addMember($researcher, $project, $otherStudent);
        $task = $this->createTask($researcher, $project, $assignedStudent);

        $response = $this->authenticatedRequest($assignedStudent)
            ->post("/api/projects/{$project->id}/tasks/{$task->id}/evidences", [
                'file' => UploadedFile::fake()->createWithContent('result.txt', 'Result'),
                'classification' => 'confidential',
                'description' => 'Resultado confidencial',
            ])
            ->assertCreated();
        $evidenceId = $response->json('data.id');
        $this->assertArrayNotHasKey('storage_path', $response->json('data'));
        $this->assertArrayNotHasKey('url', $response->json('data'));

        $this->authenticatedRequest($otherStudent)
            ->get("/api/evidences/{$evidenceId}/download")
            ->assertForbidden();

        $this->authenticatedRequest($assignedStudent)
            ->post("/api/projects/{$project->id}/tasks/{$task->id}/evidences", [
                'file' => UploadedFile::fake()->createWithContent('public.txt', 'Public'),
                'classification' => 'public',
            ])
            ->assertUnprocessable();
    }

    public function test_students_only_see_and_update_assigned_tasks_and_task_changes_are_audited(): void
    {
        [, , $researcher, $project] = $this->createProjectFixture();
        $student = $this->createUser(['student']);
        $otherStudent = $this->createUser(['student']);
        $this->addMember($researcher, $project, $student);
        $this->addMember($researcher, $project, $otherStudent);
        $milestone = $this->authenticatedRequest($researcher)
            ->postJson("/api/projects/{$project->id}/milestones", [
                'title' => 'Research milestone',
                'target_date' => now()->addWeek()->toDateString(),
            ])
            ->assertCreated()
            ->json('data');
        $ownTask = $this->authenticatedRequest($researcher)
            ->postJson("/api/projects/{$project->id}/tasks", [
                'title' => 'Own assignment',
                'assigned_to' => $student->id,
                'milestone_id' => $milestone['id'],
                'priority' => 'high',
            ])
            ->assertCreated()
            ->json('data');
        $otherTask = $this->authenticatedRequest($researcher)
            ->postJson("/api/projects/{$project->id}/tasks", [
                'title' => 'Other assignment',
                'assigned_to' => $otherStudent->id,
            ])
            ->assertCreated()
            ->json('data');

        $this->authenticatedRequest($student)
            ->getJson("/api/projects/{$project->id}/tasks")
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $ownTask['id']);

        $this->authenticatedRequest($student)
            ->patchJson("/api/projects/{$project->id}/tasks/{$ownTask['id']}/status", [
                'status' => 'in_progress',
            ])
            ->assertOk()
            ->assertJsonPath('data.status', 'in_progress');

        $this->authenticatedRequest($student)
            ->patchJson("/api/projects/{$project->id}/tasks/{$otherTask['id']}/status", [
                'status' => 'completed',
            ])
            ->assertForbidden();
        $this->authenticatedRequest($student)
            ->patchJson("/api/projects/{$project->id}/tasks/{$ownTask['id']}", [
                'title' => 'Cambiar datos del plan',
            ])
            ->assertForbidden();
        $this->authenticatedRequest($student)
            ->postJson("/api/projects/{$project->id}/tasks", [
                'title' => 'Student-created task',
                'assigned_to' => $student->id,
            ])
            ->assertForbidden();
        $this->authenticatedRequest($student)
            ->getJson("/api/projects/{$project->id}/tasks/{$ownTask['id']}/history")
            ->assertOk()
            ->assertJsonPath('data.0.action', 'status_updated');
    }

    public function test_membership_history_is_preserved_when_reactivated_and_admin_has_no_project_access(): void
    {
        [$admin, , $researcher, $project] = $this->createProjectFixture();
        $student = $this->createUser(['student']);
        $membership = $this->addMember($researcher, $project, $student);

        $this->authenticatedRequest($student)
            ->postJson("/api/projects/{$project->id}/members", ['user_id' => $student->id])
            ->assertForbidden();
        $this->authenticatedRequest($admin)
            ->getJson("/api/projects/{$project->id}")
            ->assertForbidden();
        $this->authenticatedRequest($researcher)
            ->deleteJson("/api/projects/{$project->id}/members/{$membership->id}")
            ->assertOk();

        $reactivated = $this->authenticatedRequest($researcher)
            ->postJson("/api/projects/{$project->id}/members/{$membership->id}/reactivate")
            ->assertCreated()
            ->json('data');
        $this->assertNotSame($membership->id, $reactivated['id']);
        $this->authenticatedRequest($researcher)
            ->getJson("/api/projects/{$project->id}/memberships/history")
            ->assertOk()
            ->assertJsonCount(2, 'data');
    }

    public function test_coordinator_role_without_institutional_scope_does_not_expand_student_membership_permissions(): void
    {
        [, , $researcher, $project] = $this->createProjectFixture();
        $coordinatorStudent = $this->createUser(['coordinator', 'student']);
        $this->addMember($researcher, $project, $coordinatorStudent);
        $this->createTask($researcher, $project, $coordinatorStudent);

        $this->authenticatedRequest($coordinatorStudent)
            ->getJson("/api/projects/{$project->id}")
            ->assertOk()
            ->assertJsonPath('data.permissions.manage', false);
        $this->authenticatedRequest($coordinatorStudent)
            ->getJson("/api/projects/{$project->id}/memberships/history")
            ->assertForbidden();
        $this->authenticatedRequest($coordinatorStudent)
            ->postJson("/api/projects/{$project->id}/members", [
                'user_id' => $this->createUser(['student'])->id,
            ])
            ->assertForbidden();
    }

    private function createUser(array $roles, bool $active = true): User
    {
        $user = User::create([
            'name' => 'Test '.Str::random(5),
            'email' => Str::uuid().'@example.com',
            'password_hash' => Hash::make('TestPassword123!'),
            'active' => $active,
        ]);

        $roleIds = [];
        foreach ($roles as $code) {
            $role = Role::query()->firstOrCreate(['code' => $code]);
            $roleIds[] = $role->id;
        }
        $user->roles()->sync($roleIds);

        return $user->refresh();
    }

    private function createCoordinatorScope(): array
    {
        $admin = $this->createUser(['admin']);
        $coordinator = $this->createUser(['coordinator']);
        $institution = Institution::create([
            'name' => 'Test Institution',
            'code' => 'T'.Str::upper(Str::random(5)),
            'is_active' => true,
        ]);
        CoordinatorInstitution::create([
            'coordinator_id' => $coordinator->id,
            'institution_id' => $institution->id,
            'assigned_by' => $admin->id,
            'assigned_at' => now(),
        ]);

        return [$admin, $coordinator, $institution];
    }

    private function createProjectFixture(): array
    {
        [$admin, $coordinator, $institution] = $this->createCoordinatorScope();
        $researcher = $this->createUser(['researcher']);
        $proposal = $this->createSubmittedProposal($researcher, $institution);
        $project = Project::create([
            'proposal_id' => $proposal->id,
            'source_revision_id' => $proposal->current_revision_id,
            'institution_id' => $institution->id,
            'activated_by' => $coordinator->id,
            'title' => $proposal->title,
            'description' => $proposal->description,
            'status' => Project::STATUS_ACTIVE,
            'activated_at' => now(),
        ]);

        return [$admin, $coordinator, $researcher, $project, $proposal, $institution];
    }

    private function createSubmittedProposal(User $researcher, Institution $institution): Proposal
    {
        $proposal = Proposal::create([
            'researcher_id' => $researcher->id,
            'institution_id' => $institution->id,
            'title' => 'Submitted proposal',
            'description' => 'Description',
            'status' => 'submitted',
            'submitted_at' => now(),
        ]);
        $revision = ProposalRevision::create([
            'proposal_id' => $proposal->id,
            'revision_number' => 1,
            'title' => $proposal->title,
            'description' => $proposal->description,
            'status' => 'submitted',
            'submitted_at' => now(),
        ]);
        $proposal->update(['current_revision_id' => $revision->id]);

        return $proposal->refresh();
    }

    private function createAssignment(
        ProposalRevision $revision,
        User $evaluator,
        User $assigner
    ): ProposalRevisionEvaluator {
        return ProposalRevisionEvaluator::create([
            'proposal_revision_id' => $revision->id,
            'evaluator_id' => $evaluator->id,
            'status' => 'assigned',
            'assigned_by' => $assigner->id,
            'assigned_at' => now(),
        ]);
    }

    private function createSubmittedEvaluation(
        ProposalRevisionEvaluator $assignment,
        string $verdict
    ): Evaluation {
        $assignment->update(['status' => 'completed', 'completed_at' => now()]);

        return Evaluation::create([
            'assignment_id' => $assignment->id,
            'rubric_id' => EvaluationRubric::query()->firstOrFail()->id,
            'status' => 'submitted',
            'calculated_score' => 90,
            'suggested_verdict' => 'favorable',
            'verdict' => $verdict,
            'submitted_at' => now(),
        ]);
    }

    private function recordDecision(
        Proposal $proposal,
        ProposalRevision $revision,
        User $coordinator,
        string $decision,
        int $number
    ): void {
        CoordinatorDecision::create([
            'proposal_id' => $proposal->id,
            'revision_id' => $revision->id,
            'coordinator_id' => $coordinator->id,
            'decision_number' => $number,
            'decision' => $decision,
            'decided_at' => now()->addSeconds($number),
        ]);
    }

    private function addMember(User $actor, Project $project, User $student): ProjectMembership
    {
        return ProjectMembership::create([
            'project_id' => $project->id,
            'user_id' => $student->id,
            'added_by' => $actor->id,
            'joined_at' => now(),
            'status' => 'active',
        ]);
    }

    private function createTask(User $actor, Project $project, User $student): ProjectTask
    {
        return ProjectTask::create([
            'project_id' => $project->id,
            'assigned_to' => $student->id,
            'created_by' => $actor->id,
            'title' => 'Assigned task',
            'description' => 'Task details',
            'priority' => 'medium',
            'status' => 'todo',
        ]);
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
