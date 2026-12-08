<?php

namespace Tests\Feature;

use App\Models\Proposal;
use App\Models\ProposalDocument;
use App\Models\ProposalRevision;
use App\Models\Role;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Tests\TestCase;

class ProposalDocumentTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        config([
            'sanctum.stateful' => ['localhost:5173'],
            'filesystems.default' => 'proposal-test',
            'filesystems.disks.proposal-test.visibility' => 'private',
        ]);
        Storage::fake('proposal-test');
    }

    public function test_researcher_can_upload_list_and_download_a_pdf_using_the_configured_disk(): void
    {
        $researcher = $this->createUser('researcher', ['researcher']);
        $proposal = $this->createProposal($researcher);
        $revision = $proposal->currentRevision;

        $upload = $this->authenticatedRequest($researcher)
            ->post(
                "/api/proposals/{$proposal->id}/revisions/{$revision->id}/documents",
                ['file' => $this->pdf('Research plan.pdf')]
            )
            ->assertCreated()
            ->assertJsonPath('data.proposal_id', $proposal->id)
            ->assertJsonPath('data.proposal_revision_id', $revision->id)
            ->assertJsonPath('data.file_name', 'Research plan.pdf')
            ->assertJsonPath('data.mime_type', 'application/pdf');

        $document = ProposalDocument::query()->findOrFail($upload->json('data.id'));
        $this->assertSame('proposal-test', $document->disk);
        $this->assertSame('draft', $proposal->refresh()->status);
        $this->assertArrayNotHasKey('storage_path', $upload->json('data'));
        $this->assertArrayNotHasKey('url', $upload->json('data'));
        Storage::disk('proposal-test')->assertExists($document->storage_path);

        $this->authenticatedRequest($researcher)
            ->getJson("/api/proposals/{$proposal->id}/revisions/{$revision->id}/documents")
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $document->id);

        $this->authenticatedRequest($researcher)
            ->get("/api/proposals/{$proposal->id}/revisions/{$revision->id}/documents/{$document->id}/download")
            ->assertDownload('Research plan.pdf')
            ->assertHeader('Content-Type', 'application/pdf')
            ->assertHeader('X-Content-Type-Options', 'nosniff')
            ->assertHeader('Cache-Control', 'no-store, private');
    }

    public function test_upload_rejects_non_pdf_and_pdf_with_invalid_content(): void
    {
        $researcher = $this->createUser('researcher', ['researcher']);
        $proposal = $this->createProposal($researcher);
        $revision = $proposal->currentRevision;
        $endpoint = "/api/proposals/{$proposal->id}/revisions/{$revision->id}/documents";

        $this->authenticatedRequest($researcher)
            ->post($endpoint, ['file' => UploadedFile::fake()->createWithContent('notes.txt', 'Not a PDF')])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('file');

        $this->authenticatedRequest($researcher)
            ->post($endpoint, ['file' => UploadedFile::fake()->createWithContent('fake.pdf', 'Not a PDF')])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('file');

        $this->assertDatabaseCount('proposal_documents', 0);
    }

    public function test_upload_rejects_files_over_fifteen_megabytes(): void
    {
        $researcher = $this->createUser('researcher', ['researcher']);
        $proposal = $this->createProposal($researcher);
        $revision = $proposal->currentRevision;
        $tooLarge = "%PDF-1.4\n".str_repeat('x', 15 * 1024 * 1024);

        $this->authenticatedRequest($researcher)
            ->post(
                "/api/proposals/{$proposal->id}/revisions/{$revision->id}/documents",
                ['file' => UploadedFile::fake()->createWithContent('large.pdf', $tooLarge)]
            )
            ->assertUnprocessable()
            ->assertJsonValidationErrors('file');

        $this->assertDatabaseCount('proposal_documents', 0);
    }

    public function test_only_the_researcher_owner_can_upload_or_view_documents(): void
    {
        $owner = $this->createUser('owner', ['researcher']);
        $otherResearcher = $this->createUser('other', ['researcher']);
        $student = $this->createUser('student', ['student']);
        $proposal = $this->createProposal($owner);
        $revision = $proposal->currentRevision;
        $endpoint = "/api/proposals/{$proposal->id}/revisions/{$revision->id}/documents";

        foreach ([$otherResearcher, $student] as $unauthorized) {
            $this->authenticatedRequest($unauthorized)
                ->post($endpoint, ['file' => $this->pdf()])
                ->assertForbidden();
        }

        $documentId = $this->authenticatedRequest($owner)
            ->post($endpoint, ['file' => $this->pdf()])
            ->assertCreated()
            ->json('data.id');

        $this->authenticatedRequest($otherResearcher)
            ->getJson($endpoint)
            ->assertForbidden();

        $this->authenticatedRequest($otherResearcher)
            ->get("/api/proposals/{$proposal->id}/revisions/{$revision->id}/documents/{$documentId}/download")
            ->assertForbidden();
    }

    public function test_document_cannot_be_accessed_through_another_proposal_route(): void
    {
        $researcher = $this->createUser('researcher', ['researcher']);
        $proposal = $this->createProposal($researcher);
        $otherProposal = $this->createProposal($researcher);
        $revision = $proposal->currentRevision;
        $otherRevision = $otherProposal->currentRevision;
        $documentId = $this->authenticatedRequest($researcher)
            ->post(
                "/api/proposals/{$proposal->id}/revisions/{$revision->id}/documents",
                ['file' => $this->pdf()]
            )
            ->assertCreated()
            ->json('data.id');

        $this->authenticatedRequest($researcher)
            ->get(
                "/api/proposals/{$otherProposal->id}/revisions/{$otherRevision->id}/documents/{$documentId}/download"
            )
            ->assertNotFound();
    }

    public function test_uploaded_document_remains_attached_to_its_draft_when_submission_fails(): void
    {
        $researcher = $this->createUser('researcher', ['researcher']);
        $proposal = $this->createProposal($researcher);
        $revision = $proposal->currentRevision;
        $documentId = $this->authenticatedRequest($researcher)
            ->post(
                "/api/proposals/{$proposal->id}/revisions/{$revision->id}/documents",
                ['file' => $this->pdf()]
            )
            ->assertCreated()
            ->json('data.id');

        $this->authenticatedRequest($researcher)
            ->postJson("/api/proposals/{$proposal->id}/revisions", [])
            ->assertCreated();

        $this->authenticatedRequest($researcher)
            ->postJson("/api/proposals/{$proposal->id}/revisions/{$revision->id}/submit")
            ->assertUnprocessable();

        $this->assertSame('draft', $proposal->refresh()->status);
        $this->assertDatabaseHas('proposal_documents', [
            'id' => $documentId,
            'proposal_id' => $proposal->id,
            'proposal_revision_id' => $revision->id,
        ]);
        Storage::disk('proposal-test')->assertExists(
            ProposalDocument::query()->findOrFail($documentId)->storage_path
        );
    }

    public function test_documents_can_only_be_uploaded_to_the_current_draft_revision(): void
    {
        $researcher = $this->createUser('researcher', ['researcher']);
        $proposal = $this->createProposal($researcher);
        $revision = $proposal->currentRevision;

        $this->authenticatedRequest($researcher)
            ->postJson("/api/proposals/{$proposal->id}/revisions/{$revision->id}/submit")
            ->assertOk();

        $this->authenticatedRequest($researcher)
            ->post(
                "/api/proposals/{$proposal->id}/revisions/{$revision->id}/documents",
                ['file' => $this->pdf()]
            )
            ->assertForbidden();
    }

    private function authenticatedRequest(User $user): static
    {
        return $this->actingAs($user)
            ->withSession(['session_version' => (int) $user->session_version])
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
            $role = Role::query()->firstOrCreate(['code' => $roleCode]);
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
            'status' => ProposalRevision::STATUS_DRAFT,
        ]);
        $proposal->update(['current_revision_id' => $revision->id]);

        return $proposal->refresh();
    }

    private function pdf(string $name = 'proposal.pdf'): UploadedFile
    {
        return UploadedFile::fake()->createWithContent(
            $name,
            "%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n"
        );
    }
}
