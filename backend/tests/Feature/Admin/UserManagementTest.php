<?php

namespace Tests\Feature\Admin;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Tests\TestCase;

class UserManagementTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        config([
            'sanctum.stateful' => ['localhost:5173'],
        ]);
    }

    public function test_admin_can_list_users(): void
    {
        $admin = $this->createUserWithRoles(
            ['admin'],
            'Admin Test',
            'admin@example.com'
        );

        $researcher = $this->createUserWithRoles(
            ['researcher', 'student'],
            'Researcher Test',
            'researcher@example.com'
        );

        $response = $this->authenticatedRequest($admin)
            ->getJson('/api/admin/users');

        $response->assertOk()
            ->assertJsonPath(
                'message',
                'Usuarios obtenidos correctamente.'
            )
            ->assertJsonFragment([
                'id' => $researcher->id,
                'name' => 'Researcher Test',
                'email' => 'researcher@example.com',
                'active' => true,
                'roles' => ['researcher', 'student'],
            ]);
    }

    public function test_researcher_cannot_list_users(): void
    {
        $researcher = $this->createUserWithRoles(['researcher']);

        $this->authenticatedRequest($researcher)
            ->getJson('/api/admin/users')
            ->assertForbidden();
    }

    public function test_student_cannot_list_users(): void
    {
        $student = $this->createUserWithRoles(['student']);

        $this->authenticatedRequest($student)
            ->getJson('/api/admin/users')
            ->assertForbidden();
    }

    public function test_unauthenticated_user_cannot_list_users(): void
    {
        $this->getJson('/api/admin/users')
            ->assertUnauthorized();
    }

    public function test_user_list_does_not_expose_sensitive_fields(): void
    {
        $admin = $this->createUserWithRoles(['admin']);

        $this->createUserWithRoles(['researcher']);

        $response = $this->authenticatedRequest($admin)
            ->getJson('/api/admin/users');

        $response->assertOk();

        foreach ($response->json('users') as $user) {
            $this->assertArrayNotHasKey('password_hash', $user);
            $this->assertArrayNotHasKey('session_version', $user);
        }
    }

    public function test_admin_can_create_user_with_multiple_roles(): void
    {
        $admin = $this->createUserWithRoles(['admin']);

        $this->createRole('researcher');
        $this->createRole('student');

        $response = $this->authenticatedRequest($admin)
            ->postJson('/api/admin/users', [
                'name' => 'New Researcher',
                'email' => 'newresearcher@example.com',
                'password' => 'SecurePassword123!',
                'roles' => ['researcher', 'student'],
            ]);

        $response->assertCreated()
            ->assertJsonPath(
                'message',
                'Usuario creado correctamente.'
            )
            ->assertJsonPath(
                'user.name',
                'New Researcher'
            )
            ->assertJsonPath(
                'user.email',
                'newresearcher@example.com'
            )
            ->assertJsonPath(
                'user.active',
                true
            )
            ->assertJsonPath(
                'user.roles',
                ['researcher', 'student']
            );

        $this->assertDatabaseHas('users', [
            'email' => 'newresearcher@example.com',
            'name' => 'New Researcher',
            'active' => true,
        ]);

        $user = User::where(
            'email',
            'newresearcher@example.com'
        )->firstOrFail();

        $this->assertTrue(
            Hash::check('SecurePassword123!', $user->password_hash)
        );

        $this->assertSame(0, $user->session_version);

        $this->assertDatabaseCount('user_roles', 3);
    }

    public function test_admin_cannot_create_user_with_existing_email(): void
    {
        $admin = $this->createUserWithRoles(['admin']);

        $this->createUserWithRoles(
            ['student'],
            'Existing User',
            'existing@example.com'
        );

        $this->createRole('researcher');

        $this->authenticatedRequest($admin)
            ->postJson('/api/admin/users', [
                'name' => 'Another User',
                'email' => 'existing@example.com',
                'password' => 'SecurePassword123!',
                'roles' => ['researcher'],
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['email']);
    }

    public function test_admin_cannot_create_user_with_invalid_role(): void
    {
        $admin = $this->createUserWithRoles(['admin']);

        $this->authenticatedRequest($admin)
            ->postJson('/api/admin/users', [
                'name' => 'Invalid User',
                'email' => 'invalid@example.com',
                'password' => 'SecurePassword123!',
                'roles' => ['invalid-role'],
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['roles.0']);
    }

    public function test_admin_cannot_create_user_with_duplicate_roles(): void
    {
        $admin = $this->createUserWithRoles(['admin']);

        $this->createRole('researcher');

        $this->authenticatedRequest($admin)
            ->postJson('/api/admin/users', [
                'name' => 'Duplicate Role User',
                'email' => 'duplicate@example.com',
                'password' => 'SecurePassword123!',
                'roles' => ['researcher', 'researcher'],
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['roles.1']);
    }

    public function test_non_admin_cannot_create_users(): void
    {
        $researcher = $this->createUserWithRoles(['researcher']);

        $this->createRole('student');

        $this->authenticatedRequest($researcher)
            ->postJson('/api/admin/users', [
                'name' => 'Unauthorized User',
                'email' => 'unauthorized@example.com',
                'password' => 'SecurePassword123!',
                'roles' => ['student'],
            ])
            ->assertForbidden();
    }

    public function test_admin_can_update_user_roles_and_revoke_sessions(): void
    {
        $admin = $this->createUserWithRoles(['admin']);
        $user = $this->createUserWithRoles(['researcher']);

        $this->createRole('student');
        $this->createRole('coordinator');

        $response = $this->authenticatedRequest($admin)
            ->patchJson("/api/admin/users/{$user->id}/roles", [
                'roles' => ['student', 'coordinator'],
            ]);

        $response->assertOk()
            ->assertJsonPath(
                'message',
                'Roles del usuario actualizados correctamente.'
            )
            ->assertJsonPath('user.id', $user->id);

        $this->assertEqualsCanonicalizing(
            ['student', 'coordinator'],
            $response->json('user.roles')
        );

        $this->assertSame(
            1,
            User::findOrFail($user->id)->session_version
        );
        $this->assertDatabaseMissing('user_roles', [
            'user_id' => $user->id,
            'role_id' => DB::table('roles')
                ->where('code', 'researcher')
                ->value('id'),
        ]);
    }

    public function test_unchanged_user_roles_do_not_revoke_sessions(): void
    {
        $admin = $this->createUserWithRoles(['admin']);
        $user = $this->createUserWithRoles(['researcher']);

        $this->authenticatedRequest($admin)
            ->patchJson("/api/admin/users/{$user->id}/roles", [
                'roles' => ['researcher'],
            ])
            ->assertOk()
            ->assertJsonPath('user.roles', ['researcher']);

        $this->assertSame(
            0,
            User::findOrFail($user->id)->session_version
        );
    }

    public function test_admin_cannot_update_user_with_invalid_or_duplicate_roles(): void
    {
        $admin = $this->createUserWithRoles(['admin']);
        $user = $this->createUserWithRoles(['researcher']);

        $this->authenticatedRequest($admin)
            ->patchJson("/api/admin/users/{$user->id}/roles", [
                'roles' => ['invalid-role'],
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['roles.0']);

        $this->createRole('student');

        $this->authenticatedRequest($admin)
            ->patchJson("/api/admin/users/{$user->id}/roles", [
                'roles' => ['student', 'student'],
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['roles.1']);
    }

    public function test_admin_cannot_update_user_with_empty_roles(): void
    {
        $admin = $this->createUserWithRoles(['admin']);
        $user = $this->createUserWithRoles(['researcher']);

        $this->authenticatedRequest($admin)
            ->patchJson("/api/admin/users/{$user->id}/roles", [
                'roles' => [],
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['roles']);
    }

    public function test_non_admin_cannot_update_user_roles(): void
    {
        $researcher = $this->createUserWithRoles(['researcher']);
        $user = $this->createUserWithRoles(['student']);

        $this->authenticatedRequest($researcher)
            ->patchJson("/api/admin/users/{$user->id}/roles", [
                'roles' => ['researcher'],
            ])
            ->assertForbidden();
    }

    public function test_unauthenticated_user_cannot_update_user_roles(): void
    {
        $user = $this->createUserWithRoles(['student']);

        $this->patchJson("/api/admin/users/{$user->id}/roles", [
            'roles' => ['researcher'],
        ])->assertUnauthorized();
    }

    public function test_disabled_admin_cannot_update_user_roles(): void
    {
        $admin = $this->createUserWithRoles(['admin']);
        $user = $this->createUserWithRoles(['student']);
        $this->createRole('researcher');

        DB::table('users')
            ->where('id', $admin->id)
            ->update(['active' => false]);
        $admin->refresh();

        $this->authenticatedRequest($admin)
            ->patchJson("/api/admin/users/{$user->id}/roles", [
                'roles' => ['researcher'],
            ])
            ->assertForbidden();
    }

    private function authenticatedRequest(User $user)
    {
        return $this->actingAs($user)
            ->withSession([
                'session_version' => 0,
            ])
            ->withHeaders([
                'Origin' => 'http://localhost:5173',
                'Referer' => 'http://localhost:5173',
            ]);
    }

    private function createUserWithRoles(
        array $roles,
        string $name = 'Test User',
        ?string $email = null
    ): User {
        $userId = (string) Str::uuid();

        DB::table('users')->insert([
            'id' => $userId,
            'name' => $name,
            'email' => $email ?? Str::uuid().'@example.com',
            'password_hash' => bcrypt('TestPassword123!'),
            'active' => true,
            'session_version' => 0,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        foreach ($roles as $roleCode) {
            $roleId = $this->createRole($roleCode);

            DB::table('user_roles')->insert([
                'user_id' => $userId,
                'role_id' => $roleId,
            ]);
        }

        return User::findOrFail($userId);
    }

    private function createRole(string $code): string
    {
        $existingRole = DB::table('roles')
            ->where('code', $code)
            ->first();

        if ($existingRole) {
            return $existingRole->id;
        }

        $roleId = (string) Str::uuid();

        DB::table('roles')->insert([
            'id' => $roleId,
            'code' => $code,
        ]);

        return $roleId;
    }
}
