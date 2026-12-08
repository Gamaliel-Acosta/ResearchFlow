<?php

namespace Tests\Feature;

use App\Models\Proposal;
use App\Models\ProposalRevision;
use App\Models\ProposalRevisionEvaluator;
use App\Models\Role;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Tests\TestCase;

class ProposalTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        config([
            'sanctum.stateful' => ['localhost:5173'],
        ]);
    }

    public function test_researcher_can_create_proposal_and_initial_revision(): void
    {
        $researcher = $this->createUser('researcher', ['researcher']);

        $response = $this->authenticatedRequest($researcher)
            ->postJson('/api/proposals', [
                'title' => 'Proposal about learning',
                'description' => 'A research description',
                'category' => 'education',
                'metadata' => ['field' => 'pedagogy'],
            ]);

        $response->assertCreated()
            ->assertJsonPath('data.status', 'draft')
            ->assertJsonPath('data.title', 'Proposal about learning');

        $proposal = Proposal::findOrFail($response->json('data.id'));

        $this->assertSame($researcher->id, $proposal->researcher_id);
        $this->assertDatabaseHas('proposal_revisions', [
            'proposal_id' => $proposal->id,
            'revision_number' => 1,
            'status' => 'draft',
        ]);
    }

    public function test_create_proposal_validates_required_fields(): void
    {
        $researcher = $this->createUser('researcher', ['researcher']);

        $this->authenticatedRequest($researcher)
            ->postJson('/api/proposals', [
                'description' => 'Missing title',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['title']);
    }

    public function test_student_and_admin_cannot_create_proposals(): void
    {
        $student = $this->createUser('student', ['student']);
        $admin = $this->createUser('admin', ['admin']);

        $this->authenticatedRequest($student)
            ->postJson('/api/proposals', ['title' => 'Unauthorized'])
            ->assertForbidden();

        $this->authenticatedRequest($admin)
            ->postJson('/api/proposals', ['title' => 'Unauthorized'])
            ->assertForbidden();
    }

    public function test_researcher_can_list_and_view_only_own_proposals(): void
    {
        $researcher = $this->createUser('researcher', ['researcher']);
        $other = $this->createUser('other', ['researcher']);

        $own = $this->createProposal($researcher);
        $this->createProposal($other);

        $this->authenticatedRequest($researcher)
            ->getJson('/api/proposals')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $own->id);

        $this->authenticatedRequest($researcher)
            ->getJson("/api/proposals/{$own->id}")
            ->assertOk();
    }

    public function test_researcher_cannot_view_or_edit_another_researcher_proposal(): void
    {
        $owner = $this->createUser('owner', ['researcher']);
        $other = $this->createUser('other', ['researcher']);
        $proposal = $this->createProposal($owner);

        $this->authenticatedRequest($other)
            ->getJson("/api/proposals/{$proposal->id}")
            ->assertForbidden();

        $this->authenticatedRequest($other)
            ->patchJson("/api/proposals/{$proposal->id}", [
                'title' => 'Unauthorized edit',
            ])
            ->assertForbidden();
    }

    public function test_researcher_can_edit_draft_and_cannot_edit_without_fields(): void
    {
        $researcher = $this->createUser('researcher', ['researcher']);
        $proposal = $this->createProposal($researcher);

        $this->authenticatedRequest($researcher)
            ->patchJson("/api/proposals/{$proposal->id}", [
                'title' => 'Edited proposal',
                'metadata' => ['phase' => 'draft'],
            ])
            ->assertOk()
            ->assertJsonPath('data.title', 'Edited proposal');

        $this->authenticatedRequest($researcher)
            ->patchJson("/api/proposals/{$proposal->id}", [])
            ->assertUnprocessable();
    }

    public function test_submit_blocks_edit_and_submission_is_immutable(): void
    {
        $researcher = $this->createUser('researcher', ['researcher']);
        $proposal = $this->createProposal($researcher);
        $revision = $proposal->currentRevision;

        $this->authenticatedRequest($researcher)
            ->postJson("/api/proposals/{$proposal->id}/revisions/{$revision->id}/submit")
            ->assertOk()
            ->assertJsonStructure([
                'data' => [
                    'id',
                    'proposal_id',
                    'parent_revision_id',
                    'revision_number',
                    'title',
                    'description',
                    'category',
                    'metadata',
                    'status',
                    'submitted_at',
                    'created_at',
                    'updated_at',
                ],
            ])
            ->assertJsonPath('data.id', $revision->id)
            ->assertJsonPath('data.proposal_id', $proposal->id)
            ->assertJsonPath('data.status', 'submitted');

        $this->authenticatedRequest($researcher)
            ->postJson("/api/proposals/{$proposal->id}/revisions/{$revision->id}/submit")
            ->assertForbidden();

        $proposal->refresh();
        $revision->refresh();

        $this->assertSame('submitted', $proposal->status);
        $this->assertSame('submitted', $revision->status);

        $this->authenticatedRequest($researcher)
            ->patchJson("/api/proposals/{$proposal->id}", [
                'title' => 'Direct edit after submit',
            ])
            ->assertUnprocessable();
    }

    public function test_alias_submit_uses_the_vigente_revision(): void
    {
        $researcher = $this->createUser('researcher', ['researcher']);
        $proposal = $this->createProposal($researcher);

        $this->authenticatedRequest($researcher)
            ->postJson("/api/proposals/{$proposal->id}/submit")
            ->assertOk()
            ->assertJsonPath('data.status', 'submitted');
    }

    public function test_correction_creates_new_revision_and_preserves_previous_one(): void
    {
        $researcher = $this->createUser('researcher', ['researcher']);
        $proposal = $this->createProposal($researcher);
        $firstRevision = $proposal->currentRevision;

        $this->authenticatedRequest($researcher)
            ->postJson("/api/proposals/{$proposal->id}/revisions/{$firstRevision->id}/submit")
            ->assertOk();

        $this->authenticatedRequest($researcher)
            ->postJson(
                "/api/proposals/{$proposal->id}/revisions/{$firstRevision->id}/correction",
                [
                    'title' => 'Corrected proposal',
                    'description' => 'Corrected description',
                ]
            )
            ->assertCreated();

        $proposal->refresh();
        $firstRevision->refresh();
        $correction = $proposal->currentRevision;

        $this->assertSame('submitted', $firstRevision->status);
        $this->assertSame('draft', $correction->status);
        $this->assertSame(2, $correction->revision_number);
        $this->assertSame($firstRevision->id, $correction->parent_revision_id);
        $this->assertSame('draft', $proposal->status);
    }

    public function test_assigned_evaluator_can_view_assigned_revision_only(): void
    {
        $owner = $this->createUser('owner', ['researcher']);
        $assigned = $this->createUser('assigned', ['evaluator']);
        $unassigned = $this->createUser('unassigned', ['evaluator']);
        $proposal = $this->createProposal($owner);
        $revision = $proposal->currentRevision;

        ProposalRevisionEvaluator::create([
            'proposal_revision_id' => $revision->id,
            'evaluator_id' => $assigned->id,
        ]);

        $this->authenticatedRequest($assigned)
            ->getJson(
                "/api/proposals/{$proposal->id}/revisions/{$revision->id}"
            )
            ->assertOk();

        $this->authenticatedRequest($unassigned)
            ->getJson(
                "/api/proposals/{$proposal->id}/revisions/{$revision->id}"
            )
            ->assertForbidden();
    }

    public function test_evaluator_assignment_does_not_extend_to_obsolete_revision(): void
    {
        $owner = $this->createUser('owner', ['researcher']);
        $evaluator = $this->createUser('evaluator', ['evaluator']);
        $proposal = $this->createProposal($owner);
        $firstRevision = $proposal->currentRevision;
        $assignment = ProposalRevisionEvaluator::create([
            'proposal_revision_id' => $firstRevision->id,
            'evaluator_id' => $evaluator->id,
        ]);

        $this->authenticatedRequest($owner)
            ->postJson(
                "/api/proposals/{$proposal->id}/revisions/{$firstRevision->id}/submit"
            )
            ->assertOk();

        $this->authenticatedRequest($owner)
            ->postJson(
                "/api/proposals/{$proposal->id}/revisions/{$firstRevision->id}/correction",
                []
            )
            ->assertCreated();

        $proposal->refresh();

        $this->authenticatedRequest($evaluator)
            ->getJson(
                "/api/proposals/{$proposal->id}/revisions/{$firstRevision->id}"
            )
            ->assertForbidden();

        $this->authenticatedRequest($evaluator)
            ->getJson("/api/evaluator/assignments/{$assignment->id}/evaluation")
            ->assertNotFound();

        $this->authenticatedRequest($evaluator)
            ->getJson("/api/proposals/{$proposal->id}")
            ->assertForbidden();
    }

    public function test_coordinator_admin_and_student_cannot_access_academic_resources(): void
    {
        $owner = $this->createUser('owner', ['researcher']);
        $coordinator = $this->createUser('coordinator', ['coordinator']);
        $admin = $this->createUser('admin', ['admin']);
        $student = $this->createUser('student', ['student']);
        $proposal = $this->createProposal($owner);

        foreach ([$coordinator, $admin, $student] as $user) {
            $this->authenticatedRequest($user)
                ->getJson("/api/proposals/{$proposal->id}")
                ->assertForbidden();
        }
    }

    public function test_only_vigente_revision_can_be_submitted(): void
    {
        $owner = $this->createUser('owner', ['researcher']);
        $proposal = $this->createProposal($owner);
        $oldRevision = $proposal->currentRevision;

        $this->authenticatedRequest($owner)
            ->postJson("/api/proposals/{$proposal->id}/revisions", [])
            ->assertCreated();

        $proposal->refresh();

        $this->authenticatedRequest($owner)
            ->postJson(
                "/api/proposals/{$proposal->id}/revisions/{$oldRevision->id}/submit"
            )
            ->assertUnprocessable();

        $proposal->refresh();
        $this->assertSame('draft', $proposal->status);
    }

    public function test_only_vigente_submitted_revision_can_be_corrected(): void
    {
        $owner = $this->createUser('owner', ['researcher']);
        $proposal = $this->createProposal($owner);
        $firstRevision = $proposal->currentRevision;

        $this->authenticatedRequest($owner)
            ->postJson(
                "/api/proposals/{$proposal->id}/revisions/{$firstRevision->id}/submit"
            )
            ->assertOk();

        $this->authenticatedRequest($owner)
            ->postJson(
                "/api/proposals/{$proposal->id}/revisions/{$firstRevision->id}/correction",
                []
            )
            ->assertCreated();

        $proposal->refresh();
        $correction = $proposal->currentRevision;

        $this->authenticatedRequest($owner)
            ->postJson(
                "/api/proposals/{$proposal->id}/revisions/{$firstRevision->id}/correction",
                []
            )
            ->assertUnprocessable();

        $this->assertSame('draft', $proposal->status);
        $this->assertSame('draft', $correction->status);
        $this->assertSame($firstRevision->id, $correction->parent_revision_id);
    }

    public function test_revision_route_must_belong_to_proposal(): void
    {
        $owner = $this->createUser('owner', ['researcher']);
        $proposal = $this->createProposal($owner);
        $otherProposal = $this->createProposal($owner);

        $this->authenticatedRequest($owner)
            ->getJson(
                "/api/proposals/{$proposal->id}/revisions/{$otherProposal->currentRevision->id}"
            )
            ->assertNotFound();
    }

    private function authenticatedRequest(User $user): static
    {
        return $this->actingAs($user)
            ->withSession([
                'session_version' => (int) $user->session_version,
            ])
            ->withHeaders([
                'Origin' => 'http://localhost:5173',
                'Referer' => 'http://localhost:5173',
            ]);
    }

    private function createUser(string $key, array $roles): User
    {
        $user = User::create([
            'name' => ucfirst($key),
            'email' => $key.'-'.Str::uuid().'@example.com',
            'password_hash' => Hash::make('TestPassword123!'),
            'active' => true,
        ]);

        $roleIds = [];
        foreach ($roles as $roleCode) {
            $role = Role::query()->firstOrCreate([
                'code' => $roleCode,
            ]);
            $roleIds[] = $role->id;
        }
        $user->roles()->sync($roleIds);

        return $user->refresh();
    }

    private function createProposal(User $researcher): Proposal
    {
        $proposal = Proposal::create([
            'researcher_id' => $researcher->id,
            'title' => 'Test proposal',
            'description' => 'Test description',
            'category' => 'testing',
            'status' => Proposal::STATUS_DRAFT,
        ]);

        $revision = ProposalRevision::create([
            'proposal_id' => $proposal->id,
            'revision_number' => 1,
            'title' => $proposal->title,
            'description' => $proposal->description,
            'category' => $proposal->category,
            'metadata' => $proposal->metadata,
            'status' => ProposalRevision::STATUS_DRAFT,
        ]);

        $proposal->update([
            'current_revision_id' => $revision->id,
        ]);

        return $proposal->refresh();
    }
}
