<?php

namespace Tests\Feature\Admin;

use App\Models\Role;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Tests\TestCase;

class UserStatusTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        config([
            'sanctum.stateful' => ['localhost:5173'],
        ]);
    }

    public function test_admin_can_deactivate_another_user(): void
    {
        $admin = $this->createUser('admin@test.com', ['admin']);
        $target = $this->createUser('student@test.com', ['student']);

        $this->authenticatedRequest($admin)
            ->patchJson("/api/admin/users/{$target->id}/status", [
                'active' => false,
            ])
            ->assertOk()
            ->assertJsonPath('user.active', false);

        $this->assertDatabaseHas('users', [
            'id' => $target->id,
            'active' => false,
            'session_version' => 1,
        ]);
    }

    public function test_admin_can_activate_a_deactivated_user(): void
    {
        $admin = $this->createUser('admin@test.com', ['admin']);
        $target = $this->createUser(
            'student@test.com',
            ['student'],
            false,
            1
        );

        $this->authenticatedRequest($admin)
            ->patchJson("/api/admin/users/{$target->id}/status", [
                'active' => true,
            ])
            ->assertOk()
            ->assertJsonPath('user.active', true);

        $this->assertDatabaseHas('users', [
            'id' => $target->id,
            'active' => true,
            'session_version' => 1,
        ]);
    }

    public function test_admin_cannot_deactivate_its_own_account(): void
    {
        $admin = $this->createUser('admin@test.com', ['admin']);

        $this->authenticatedRequest($admin)
            ->patchJson("/api/admin/users/{$admin->id}/status", [
                'active' => false,
            ])
            ->assertUnprocessable()
            ->assertJson([
                'message' => 'No puedes desactivar tu propia cuenta.',
            ]);

        $this->assertDatabaseHas('users', [
            'id' => $admin->id,
            'active' => true,
            'session_version' => 0,
        ]);
    }

    public function test_non_admin_cannot_change_user_status(): void
    {
        $student = $this->createUser('student@test.com', ['student']);
        $target = $this->createUser('target@test.com', ['researcher']);

        $this->authenticatedRequest($student)
            ->patchJson("/api/admin/users/{$target->id}/status", [
                'active' => false,
            ])
            ->assertForbidden();

        $this->assertDatabaseHas('users', [
            'id' => $target->id,
            'active' => true,
            'session_version' => 0,
        ]);
    }

    public function test_invalid_status_value_is_rejected(): void
    {
        $admin = $this->createUser('admin@test.com', ['admin']);
        $target = $this->createUser('target@test.com', ['student']);

        $this->authenticatedRequest($admin)
            ->patchJson("/api/admin/users/{$target->id}/status", [
                'active' => 'invalid',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('active');

        $this->assertDatabaseHas('users', [
            'id' => $target->id,
            'active' => true,
            'session_version' => 0,
        ]);
    }

    public function test_repeating_current_status_does_not_revoke_sessions(): void
    {
        $admin = $this->createUser('admin@test.com', ['admin']);
        $target = $this->createUser(
            'student@test.com',
            ['student'],
            true,
            5
        );

        $this->authenticatedRequest($admin)
            ->patchJson("/api/admin/users/{$target->id}/status", [
                'active' => true,
            ])
            ->assertOk()
            ->assertJsonPath('user.active', true);

        $this->assertDatabaseHas('users', [
            'id' => $target->id,
            'active' => true,
            'session_version' => 5,
        ]);
    }

    public function test_reactivating_user_does_not_restore_old_sessions(): void
    {
        $admin = $this->createUser('admin@test.com', ['admin']);
        $target = $this->createUser(
            'student@test.com',
            ['student'],
            false,
            3
        );

        $this->authenticatedRequest($admin)
            ->patchJson("/api/admin/users/{$target->id}/status", [
                'active' => true,
            ])
            ->assertOk();

        $this->assertDatabaseHas('users', [
            'id' => $target->id,
            'active' => true,
            'session_version' => 3,
        ]);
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


    private function createUser(
        string $email,
        array $roles = [],
        bool $active = true,
        int $sessionVersion = 0
    ): User {
        $user = User::create([
            'name' => 'Test User',
            'email' => $email,
            'password_hash' => Hash::make('TestPassword123!'),
            'active' => $active,
        ]);

        // session_version es un campo protegido contra asignación masiva.
        $user->forceFill([
            'session_version' => $sessionVersion,
        ])->save();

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
}
