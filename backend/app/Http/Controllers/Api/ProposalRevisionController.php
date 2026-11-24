<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreProposalRevisionRequest;
use App\Http\Resources\ProposalRevisionResource;
use App\Models\Proposal;
use App\Models\ProposalRevision;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

class ProposalRevisionController extends Controller
{
    public function index(Proposal $proposal): JsonResponse
    {
        Gate::authorize('view', $proposal);

        $revisions = $proposal->revisions()
            ->with([])
            ->get()
            ->filter(function (ProposalRevision $revision) use ($proposal) {
                return $revision->proposal_id === $proposal->id
                    && Gate::allows('view', $revision);
            })
            ->values();

        return ProposalRevisionResource::collection($revisions)
            ->response();
    }

    public function show(
        Proposal $proposal,
        ProposalRevision $revision
    ): ProposalRevisionResource {
        $this->ensureRevisionBelongsToProposal($proposal, $revision);
        Gate::authorize('view', $revision);

        return new ProposalRevisionResource($revision);
    }

    public function store(
        StoreProposalRevisionRequest $request,
        Proposal $proposal
    ): JsonResponse {
        Gate::authorize('create', ProposalRevision::class);
        Gate::authorize('submit', $proposal);

        $validated = $request->validated();

        $revision = DB::transaction(function () use ($proposal, $validated) {
            $proposal = Proposal::query()
                ->whereKey($proposal->id)
                ->lockForUpdate()
                ->firstOrFail();

            if (! $proposal->isDraft()) {
                throw ValidationException::withMessages([
                    'proposal' => 'Solo puede crearse una revisión borrador mientras la propuesta esté en borrador.',
                ]);
            }

            $revisionNumber = (int) $proposal->revisions()
                ->lockForUpdate()
                ->max('revision_number') + 1;

            $revision = ProposalRevision::create([
                'proposal_id' => $proposal->id,
                'parent_revision_id' => $proposal->current_revision_id,
                'revision_number' => $revisionNumber,
                'title' => $validated['title'] ?? $proposal->title,
                'description' => array_key_exists('description', $validated)
                    ? $validated['description']
                    : $proposal->description,
                'category' => array_key_exists('category', $validated)
                    ? $validated['category']
                    : $proposal->category,
                'metadata' => array_key_exists('metadata', $validated)
                    ? $validated['metadata']
                    : $proposal->metadata,
                'status' => ProposalRevision::STATUS_DRAFT,
            ]);

            $proposal->update([
                'current_revision_id' => $revision->id,
            ]);

            return $revision;
        });

        return (new ProposalRevisionResource($revision))
            ->response()
            ->setStatusCode(201);
    }

    public function submit(
        Proposal $proposal,
        ProposalRevision $revision
    ): ProposalRevisionResource|JsonResponse {
        $this->ensureRevisionBelongsToProposal($proposal, $revision);
        Gate::authorize('submit', $revision);

        if ($revision->isSubmitted()) {
            throw ValidationException::withMessages([
                'revision' => 'La revisión ya fue enviada.',
            ]);
        }

        $revision = DB::transaction(function () use ($proposal, $revision) {
            $proposal = Proposal::query()
                ->whereKey($proposal->id)
                ->lockForUpdate()
                ->firstOrFail();
            $revision = ProposalRevision::query()
                ->whereKey($revision->id)
                ->lockForUpdate()
                ->firstOrFail();

            if (! $proposal->isDraft()) {
                throw ValidationException::withMessages([
                    'proposal' => 'Solo una propuesta en borrador puede enviarse.',
                ]);
            }
            if ($proposal->current_revision_id !== $revision->id) {
                throw ValidationException::withMessages([
                    'revision' => 'Solo la revisión vigente puede enviarse.',
                ]);
            }
            if ($revision->isSubmitted()) {
                throw ValidationException::withMessages([
                    'revision' => 'La revisión ya fue enviada.',
                ]);
            }

            $submittedAt = now();
            $revision->update([
                'status' => ProposalRevision::STATUS_SUBMITTED,
                'submitted_at' => $submittedAt,
            ]);
            $proposal->update([
                'status' => Proposal::STATUS_SUBMITTED,
                'current_revision_id' => $revision->id,
                'submitted_at' => $submittedAt,
            ]);

            return $revision->refresh();
        });

        return new ProposalRevisionResource($revision);
    }

    public function submitAlias(Proposal $proposal): ProposalRevisionResource
    {
        Gate::authorize('submit', $proposal);

        $revision = $proposal->currentRevision;
        if (! $revision) {
            throw ValidationException::withMessages([
                'revision' => 'La propuesta no tiene una revisión vigente.',
            ]);
        }

        Gate::authorize('submit', $revision);

        if ($revision->isSubmitted()) {
            throw ValidationException::withMessages([
                'revision' => 'La revisión ya fue enviada.',
            ]);
        }

        $result = $this->submit($proposal, $revision);

        return $result instanceof ProposalRevisionResource
            ? $result
            : new ProposalRevisionResource($revision->refresh());
    }

    public function correction(
        StoreProposalRevisionRequest $request,
        Proposal $proposal,
        ProposalRevision $revision
    ): JsonResponse {
        $this->ensureRevisionBelongsToProposal($proposal, $revision);
        Gate::authorize('correct', $revision);

        $validated = $request->validated();

        $correction = DB::transaction(function () use (
            $proposal,
            $revision,
            $validated
        ) {
            $proposal = Proposal::query()
                ->whereKey($proposal->id)
                ->lockForUpdate()
                ->firstOrFail();
            $revision = ProposalRevision::query()
                ->whereKey($revision->id)
                ->lockForUpdate()
                ->firstOrFail();

            if ($proposal->status !== Proposal::STATUS_SUBMITTED) {
                throw ValidationException::withMessages([
                    'proposal' => 'Solo una propuesta enviada puede corregirse mediante una nueva revisión.',
                ]);
            }
            if ($proposal->current_revision_id !== $revision->id) {
                throw ValidationException::withMessages([
                    'revision' => 'Solo la revisión enviada vigente puede corregirse.',
                ]);
            }
            if (! $revision->isSubmitted()) {
                throw ValidationException::withMessages([
                    'revision' => 'Solo una revisión enviada puede corregirse mediante una nueva revisión.',
                ]);
            }

            $revisionNumber = (int) $proposal->revisions()
                ->lockForUpdate()
                ->max('revision_number') + 1;

            $correction = ProposalRevision::create([
                'proposal_id' => $proposal->id,
                'parent_revision_id' => $revision->id,
                'revision_number' => $revisionNumber,
                'title' => $validated['title'] ?? $revision->title,
                'description' => array_key_exists('description', $validated)
                    ? $validated['description']
                    : $revision->description,
                'category' => array_key_exists('category', $validated)
                    ? $validated['category']
                    : $revision->category,
                'metadata' => array_key_exists('metadata', $validated)
                    ? $validated['metadata']
                    : $revision->metadata,
                'status' => ProposalRevision::STATUS_DRAFT,
            ]);

            $proposal->update([
                'status' => Proposal::STATUS_DRAFT,
                'current_revision_id' => $correction->id,
                'submitted_at' => null,
                'title' => $correction->title,
                'description' => $correction->description,
                'category' => $correction->category,
                'metadata' => $correction->metadata,
            ]);

            return $correction;
        });

        return (new ProposalRevisionResource($correction))
            ->response()
            ->setStatusCode(201);
    }

    private function ensureRevisionBelongsToProposal(
        Proposal $proposal,
        ProposalRevision $revision
    ): void {
        abort_unless(
            $revision->proposal_id === $proposal->id,
            404
        );
    }
}
