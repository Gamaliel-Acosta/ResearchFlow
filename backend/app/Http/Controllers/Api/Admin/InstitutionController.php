<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\AssignCoordinatorInstitutionRequest;
use App\Http\Requests\SetProposalInstitutionRequest;
use App\Http\Requests\StoreInstitutionRequest;
use App\Http\Requests\UpdateInstitutionRequest;
use App\Http\Resources\CoordinatorInstitutionResource;
use App\Http\Resources\InstitutionResource;
use App\Http\Resources\ProposalResource;
use App\Models\CoordinatorInstitution;
use App\Models\Institution;
use App\Models\Project;
use App\Models\Proposal;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class InstitutionController extends Controller
{
    public function index(): JsonResponse
    {
        return InstitutionResource::collection(
            Institution::query()->orderBy('name')->paginate(50)
        )->response();
    }

    public function store(StoreInstitutionRequest $request): JsonResponse
    {
        $institution = Institution::create($request->validated() + [
            'is_active' => true,
        ]);

        return (new InstitutionResource($institution))
            ->response()
            ->setStatusCode(201);
    }

    public function update(
        UpdateInstitutionRequest $request,
        Institution $institution
    ): InstitutionResource {
        $institution->update($request->validated());

        return new InstitutionResource($institution->refresh());
    }

    public function assignCoordinator(
        AssignCoordinatorInstitutionRequest $request,
        Institution $institution
    ): JsonResponse {
        $coordinator = User::query()
            ->with('roles')
            ->findOrFail($request->validated('coordinator_id'));

        if ($coordinator->id === $request->user()->id) {
            throw ValidationException::withMessages([
                'coordinator_id' => 'Un administrador no puede asignarse a sí mismo como coordinador institucional.',
            ]);
        }

        if (! $coordinator->active || ! $coordinator->hasRole('coordinator')) {
            throw ValidationException::withMessages([
                'coordinator_id' => 'El usuario debe estar activo y tener el rol coordinator.',
            ]);
        }

        $assignment = DB::transaction(function () use (
            $request,
            $institution,
            $coordinator
        ) {
            User::query()
                ->whereKey($coordinator->id)
                ->lockForUpdate()
                ->firstOrFail();
            Institution::query()
                ->whereKey($institution->id)
                ->lockForUpdate()
                ->firstOrFail();

            if (! $institution->is_active) {
                throw ValidationException::withMessages([
                    'institution_id' => 'No se pueden asignar coordinadores a una institución inactiva.',
                ]);
            }

            $existing = CoordinatorInstitution::query()
                ->where('coordinator_id', $coordinator->id)
                ->where('institution_id', $institution->id)
                ->whereNull('revoked_at')
                ->first();

            if ($existing) {
                throw ValidationException::withMessages([
                    'coordinator_id' => 'Ya existe un registro de asignación para este coordinador e institución.',
                ]);
            }

            return CoordinatorInstitution::create([
                'coordinator_id' => $coordinator->id,
                'institution_id' => $institution->id,
                'assigned_by' => $request->user()->id,
                'assigned_at' => now(),
            ]);
        });

        return (new CoordinatorInstitutionResource(
            $assignment->load('institution')
        ))->response()->setStatusCode(201);
    }

    public function coordinatorInstitutions(User $coordinator): JsonResponse
    {
        abort_unless($coordinator->hasRole('coordinator'), 404);

        $assignments = CoordinatorInstitution::query()
            ->with('institution')
            ->where('coordinator_id', $coordinator->id)
            ->orderByDesc('assigned_at')
            ->get();

        return CoordinatorInstitutionResource::collection($assignments)
            ->response();
    }

    public function revokeCoordinator(
        Request $request,
        Institution $institution,
        User $coordinator
    ): JsonResponse {
        abort_unless($coordinator->hasRole('coordinator'), 404);

        $assignment = CoordinatorInstitution::query()
            ->where('institution_id', $institution->id)
            ->where('coordinator_id', $coordinator->id)
            ->firstOrFail();

        if ($assignment->revoked_at) {
            throw ValidationException::withMessages([
                'assignment' => 'La asignación ya fue revocada.',
            ]);
        }

        $assignment->update([
            'revoked_by' => $request->user()->id,
            'revoked_at' => now(),
        ]);

        return response()->json([
            'message' => 'Asignación institucional revocada.',
            'data' => new CoordinatorInstitutionResource(
                $assignment->refresh()->load('institution')
            ),
        ]);
    }

    public function assignProposalInstitution(
        SetProposalInstitutionRequest $request,
        Proposal $proposal
    ): ProposalResource {
        $institution = Institution::query()
            ->whereKey($request->validated('institution_id'))
            ->where('is_active', true)
            ->firstOrFail();

        $proposal = DB::transaction(function () use ($proposal, $institution) {
            $lockedProposal = Proposal::query()
                ->whereKey($proposal->id)
                ->lockForUpdate()
                ->firstOrFail();
            $lockedInstitution = Institution::query()
                ->whereKey($institution->id)
                ->lockForUpdate()
                ->firstOrFail();

            if (! $lockedInstitution->is_active) {
                throw ValidationException::withMessages([
                    'institution_id' => 'La institución debe estar activa.',
                ]);
            }
            if (Project::query()->where('proposal_id', $lockedProposal->id)->exists()) {
                throw ValidationException::withMessages([
                    'institution_id' => 'No se puede cambiar la institución de una propuesta que ya originó un proyecto.',
                ]);
            }

            $lockedProposal->update(['institution_id' => $lockedInstitution->id]);

            return $lockedProposal;
        });

        return new ProposalResource(
            $proposal->refresh()->load(['researcher', 'currentRevision'])
        );
    }
}
