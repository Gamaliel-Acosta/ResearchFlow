<?php

namespace Tests\Feature;

use App\Models\Role;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Route;
use Tests\TestCase;

class RbacMiddlewareTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        Route::middleware(['auth:sanctum', 'role:admin'])
            ->get('/api/rbac-admin-test', function () {
                return response()->json([
                    'message' => 'Acceso autorizado.',
                ]);
            });

        Route::middleware(['auth:sanctum', 'role:student'])
            ->get('/api/rbac-student-test', function () {
                return response()->json([
                    'message' => 'Acceso autorizado.',
                ]);
            });

        Route::middleware(['auth:sanctum', 'role:admin,student'])
            ->get('/api/rbac-multiple-roles-test', function () {
                return response()->json([
                    'message' => 'Acceso autorizado.',
                ]);
            });

        Route::middleware(['auth:sanctum', 'role:invalid-role'])
            ->get('/api/rbac-invalid-role-test', function () {
                return response()->json([
                    'message' => 'Acceso autorizado.',
                ]);
            });

        Route::middleware(['auth:sanctum', 'role'])
            ->get('/api/rbac-empty-role-test', function () {
                return response()->json([
                    'message' => 'Acceso autorizado.',
                ]);
            });
    }

    /**
     * An unauthenticated user cannot access protected routes.
     */
    public function test_unauthenticated_user_receives_401(): void
    {
        $response = $this->getJson('/api/rbac-admin-test');

        $response->assertUnauthorized();
    }

    /**
     * A user with the required role can access the route.
     */
    public function test_user_with_authorized_role_receives_200(): void
    {
        $user = $this->createUserWithRole(Role::ADMIN);

        $response = $this->actingAs($user)
            ->getJson('/api/rbac-admin-test');

        $response->assertOk()
            ->assertJson([
                'message' => 'Acceso autorizado.',
            ]);
    }

    /**
     * A user without the required role cannot access the route.
     */
    public function test_user_without_required_role_receives_403(): void
    {
        $user = $this->createUserWithRole(Role::STUDENT);

        $response = $this->actingAs($user)
            ->getJson('/api/rbac-admin-test');

        $response->assertForbidden();
    }

    /**
     * Disabled accounts cannot access protected routes.
     */
    public function test_disabled_user_receives_403(): void
    {
        $user = $this->createUserWithRole(Role::ADMIN, false);

        $response = $this->actingAs($user)
            ->getJson('/api/rbac-admin-test');

        $response->assertForbidden();
    }

    /**
     * A user with multiple roles can access a route
     * if at least one of the roles is authorized.
     */
    public function test_user_with_multiple_roles_is_authorized(): void
    {
        $user = User::create([
            'name' => 'RBAC Multiple Roles Test',
            'email' => 'rbac-multiple@example.com',
            'password_hash' => 'test-password',
            'active' => true,
        ]);

        $adminRole = $this->createRole(Role::ADMIN);
        $studentRole = $this->createRole(Role::STUDENT);

        $user->roles()->attach([
            $adminRole->id,
            $studentRole->id,
        ]);

        $response = $this->actingAs($user)
            ->getJson('/api/rbac-multiple-roles-test');

        $response->assertOk()
            ->assertJson([
                'message' => 'Acceso autorizado.',
            ]);
    }

    /**
     * Invalid role definitions are rejected.
     */
    public function test_invalid_role_definition_receives_403(): void
    {
        $user = $this->createUserWithRole(Role::ADMIN);

        $response = $this->actingAs($user)
            ->getJson('/api/rbac-invalid-role-test');

        $response->assertForbidden();
    }

    /**
     * Empty role definitions are rejected.
     */
    public function test_empty_role_definition_receives_403(): void
    {
        $user = $this->createUserWithRole(Role::ADMIN);

        $response = $this->actingAs($user)
            ->getJson('/api/rbac-empty-role-test');

        $response->assertForbidden();
    }

    /**
     * Create a user and assign the specified role.
     */
    private function createUserWithRole(
        string $roleCode,
        bool $active = true
    ): User {
        $user = User::create([
            'name' => 'RBAC Test User',
            'email' => 'rbac-' . $roleCode . '-' . uniqid() . '@example.com',
            'password_hash' => 'test-password',
            'active' => $active,
        ]);

        $role = $this->createRole($roleCode);

        $user->roles()->attach($role->id);

        return $user;
    }

    /**
     * Create a role in the test database.
     */
    private function createRole(string $code): Role
    {
        return Role::create([
            'code' => $code,
        ]);
    }
}