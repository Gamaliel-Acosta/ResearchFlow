<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreProposalRequest;
use App\Http\Requests\UpdateProposalRequest;
use App\Http\Resources\ProposalResource;
use App\Models\Proposal;
use App\Models\ProposalRevision;
use App\Services\CoordinatorScopeService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

class ProposalController extends Controller
{
    public function index(
        Request $request,
        CoordinatorScopeService $coordinatorScope
    ): JsonResponse {
        Gate::authorize('viewAny', Proposal::class);

        $query = Proposal::query()
            ->with(['researcher', 'currentRevision'])
            ->latest();

        $user = $request->user();
        $query->where(function ($visibility) use ($user, $coordinatorScope) {
            if ($user->hasRole('researcher')) {
                $visibility->where('researcher_id', $user->id);
            }

            if ($user->hasRole('evaluator')) {
                $evaluatorVisibility = fn ($evaluatorQuery) => $evaluatorQuery
                    ->visibleToEvaluator($user);

                if ($user->hasRole('researcher')) {
                    $visibility->orWhere($evaluatorVisibility);
                } else {
                    $visibility->where($evaluatorVisibility);
                }
            }

            if ($user->hasRole('coordinator')) {
                $coordinatorVisibility = fn ($coordinatorQuery) => $coordinatorScope
                    ->constrainProposals($coordinatorQuery, $user);

                if ($user->hasAnyRole(['researcher', 'evaluator'])) {
                    $visibility->orWhere($coordinatorVisibility);
                } else {
                    $visibility->where($coordinatorVisibility);
                }
            }
        });

        if ($status = $request->query('status')) {
            $query->where('status', $status);
        }
        if ($search = $request->query('search')) {
            $query->where(function ($query) use ($search) {
                $query->where('title', 'like', '%'.$search.'%')
                    ->orWhere('category', 'like', '%'.$search.'%');
            });
        }

        $proposals = $query->paginate(
            min(max((int) $request->query('per_page', 15), 1), 100)
        );

        return ProposalResource::collection($proposals)
            ->response();
    }

    public function store(StoreProposalRequest $request): JsonResponse
    {
        Gate::authorize('create', Proposal::class);

        $validated = $request->validated();

        $proposal = DB::transaction(function () use ($request, $validated) {
            $proposal = Proposal::create([
                'researcher_id' => $request->user()->id,
                'title' => $validated['title'],
                'description' => $validated['description'] ?? null,
                'category' => $validated['category'] ?? null,
                'metadata' => $validated['metadata'] ?? null,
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

            $proposal->update(['current_revision_id' => $revision->id]);

            return $proposal->refresh()->load(['researcher', 'currentRevision']);
        });

        return (new ProposalResource($proposal))
            ->response()
            ->setStatusCode(201);
    }

    public function show(Proposal $proposal): ProposalResource
    {
        Gate::authorize('view', $proposal);

        return new ProposalResource($proposal->loadMissing(['researcher', 'currentRevision']));
    }

    public function update(
        UpdateProposalRequest $request,
        Proposal $proposal
    ): ProposalResource|JsonResponse {
        Gate::authorize('update', $proposal);

        if (! $proposal->isDraft()) {
            throw ValidationException::withMessages([
                'proposal' => 'Una propuesta enviada no puede modificarse directamente.',
            ]);
        }

        $validated = $request->validated();
        if ($validated === []) {
            throw ValidationException::withMessages([
                'proposal' => 'Debe proporcionar al menos un campo editable.',
            ]);
        }

        $proposal = DB::transaction(function () use ($proposal, $validated) {
            $proposal = Proposal::query()
                ->whereKey($proposal->id)
                ->lockForUpdate()
                ->firstOrFail();

            if (! $proposal->isDraft()) {
                throw ValidationException::withMessages([
                    'proposal' => 'Una propuesta enviada no puede modificarse directamente.',
                ]);
            }

            $proposal->update($validated);

            if ($revision = $proposal->currentRevision()->lockForUpdate()->first()) {
                if (! $revision->isSubmitted()) {
                    $revision->update([
                        'title' => $proposal->title,
                        'description' => $proposal->description,
                        'category' => $proposal->category,
                        'metadata' => $proposal->metadata,
                    ]);
                }
            }

            return $proposal->refresh()->load(['researcher', 'currentRevision']);
        });

        return new ProposalResource($proposal);
    }

    public function status(Proposal $proposal): JsonResponse
    {
        Gate::authorize('view', $proposal);

        return response()->json([
            'proposal_status' => $proposal->status,
            'revision_status' => $proposal->currentRevision?->status,
            'revision_id' => $proposal->current_revision_id,
            'submitted_at' => $proposal->submitted_at?->toISOString(),
        ]);
    }
}
