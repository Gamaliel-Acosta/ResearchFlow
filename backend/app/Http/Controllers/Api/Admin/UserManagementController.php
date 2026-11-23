<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Models\Role;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rule;

class UserManagementController extends Controller
{
    public function index(): JsonResponse
    {
        $users = User::query()
            ->with('roles:id,code')
            ->orderBy('name')
            ->get()
            ->map(function (User $user) {
                return [
                    'id' => $user->id,
                    'name' => $user->name,
                    'email' => $user->email,
                    'active' => $user->active,
                    'roles' => $this->roleCodes($user),
                ];
            });

        return response()->json([
            'message' => 'Usuarios obtenidos correctamente.',
            'users' => $users,
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'email' => [
                'required',
                'string',
                'email',
                'max:254',
                'unique:users,email',
            ],
            'password' => ['required', 'string', 'min:12'],
            'roles' => ['required', 'array', 'min:1'],
            'roles.*' => [
                'required',
                'string',
                'distinct',
                Rule::in(Role::CODES),
                Rule::exists('roles', 'code'),
            ],
        ]);

        $user = DB::transaction(function () use ($validated) {
            $user = User::create([
                'name' => $validated['name'],
                'email' => $validated['email'],
                'password_hash' => Hash::make($validated['password']),
                'active' => true,
            ]);

            $roleIds = Role::query()
                ->whereIn('code', $validated['roles'])
                ->pluck('id')
                ->all();

            $user->roles()->sync($roleIds);

            return $user;
        });

        $user->load('roles');

        return response()->json([
            'message' => 'Usuario creado correctamente.',
            'user' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'active' => $user->active,
                'roles' => $this->roleCodes($user),
            ],
        ], 201);
    }

    public function updateRoles(Request $request, User $user): JsonResponse
    {
        $validated = $request->validate([
            'roles' => ['required', 'array', 'min:1'],
            'roles.*' => [
                'required',
                'string',
                'distinct',
                Rule::in(Role::CODES),
                Rule::exists('roles', 'code'),
            ],
        ]);

        DB::transaction(function () use ($user, $validated) {
            $user->syncRoles($validated['roles']);
        });

        $user->load('roles');

        return response()->json([
            'message' => 'Roles del usuario actualizados correctamente.',
            'user' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'active' => $user->active,
                'roles' => $this->roleCodes($user),
            ],
        ]);
    }

    private function roleCodes(User $user): array
    {
        return $user->roles
            ->pluck('code')
            ->sortBy(
                fn (string $code): int => (int) array_search(
                    $code,
                    Role::CODES,
                    true
                )
            )
            ->values()
            ->all();
    }

    public function updateStatus(Request $request, User $user): JsonResponse
    {
        $validated = $request->validate([
            'active' => ['required', 'boolean'],
        ]);

        $newStatus = (bool) $validated['active'];

        if (!$newStatus && $request->user()->is($user)) {
            return response()->json([
                'message' => 'No puedes desactivar tu propia cuenta.',
            ], 422);
        }

        if ($user->active === $newStatus) {
            return response()->json([
                'message' => 'El usuario ya tiene el estado solicitado.',
                'user' => [
                    'id' => $user->id,
                    'name' => $user->name,
                    'email' => $user->email,
                    'active' => $user->active,
                ],
            ]);
        }

        DB::transaction(function () use ($user, $newStatus) {
            $user->update([
                'active' => $newStatus,
            ]);

            if (!$newStatus) {
                $user->revokeSessions();
            }
        });

        return response()->json([
            'message' => $newStatus
                ? 'Usuario activado correctamente.'
                : 'Usuario desactivado correctamente.',
            'user' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'active' => $user->active,
            ],
        ]);
    }
}
