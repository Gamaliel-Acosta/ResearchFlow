<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

class UserSessionRevocationTest extends TestCase
{
    use RefreshDatabase;

    public function test_revoke_sessions_increments_user_session_version(): void
    {
        $userId = $this->createUser();

        $user = User::findOrFail($userId);

        $this->assertSame(0, $user->session_version);

        $user->revokeSessions();

        $this->assertSame(1, $user->session_version);

        $user->revokeSessions();

        $this->assertSame(2, $user->session_version);
    }

    public function test_revoke_sessions_does_not_affect_other_users(): void
    {
        $userId = $this->createUser();
        $otherUserId = $this->createUser();

        $user = User::findOrFail($userId);
        $otherUser = User::findOrFail($otherUserId);

        $user->revokeSessions();

        $user->refresh();
        $otherUser->refresh();

        $this->assertSame(1, $user->session_version);
        $this->assertSame(0, $otherUser->session_version);
    }

    public function test_assign_roles_adds_roles_and_revokes_sessions(): void
    {
        $user = User::findOrFail($this->createUser());

        $this->createRole('student');
        $this->createRole('researcher');

        $user->assignRoles(['student']);

        $this->assertTrue($user->hasRole('student'));
        $this->assertSame(1, $user->session_version);

        $user->assignRoles(['researcher']);

        $this->assertTrue($user->hasRole('researcher'));
        $this->assertTrue($user->hasRole('student'));
        $this->assertSame(2, $user->session_version);
    }

    public function test_assigning_existing_role_does_not_revoke_sessions(): void
    {
        $user = User::findOrFail($this->createUser());

        $this->createRole('student');

        $user->assignRoles(['student']);
        $this->assertSame(1, $user->session_version);

        $user->assignRoles(['student']);

        $this->assertSame(1, $user->session_version);
    }

    public function test_sync_roles_replaces_roles_and_revokes_sessions(): void
    {
        $user = User::findOrFail($this->createUser());

        $this->createRole('student');
        $this->createRole('researcher');

        $user->assignRoles(['student']);

        $user->syncRoles(['researcher']);

        $this->assertTrue($user->hasRole('researcher'));
        $this->assertFalse($user->hasRole('student'));
        $this->assertSame(2, $user->session_version);
    }

    public function test_syncing_same_roles_does_not_revoke_sessions(): void
    {
        $user = User::findOrFail($this->createUser());

        $this->createRole('student');

        $user->assignRoles(['student']);

        $user->syncRoles(['student']);

        $this->assertSame(1, $user->session_version);
    }

    public function test_remove_role_revokes_sessions_when_role_exists(): void
    {
        $user = User::findOrFail($this->createUser());

        $this->createRole('student');

        $user->assignRoles(['student']);

        $user->removeRole('student');

        $this->assertFalse($user->hasRole('student'));
        $this->assertSame(2, $user->session_version);
    }

    public function test_remove_unassigned_role_does_not_revoke_sessions(): void
    {
        $user = User::findOrFail($this->createUser());

        $this->createRole('student');

        $user->removeRole('student');

        $this->assertSame(0, $user->session_version);
    }

    private function createUser(): string
    {
        $id = (string) Str::uuid();

        DB::table('users')->insert([
            'id' => $id,
            'name' => 'Test User',
            'email' => Str::uuid() . '@example.com',
            'password_hash' => bcrypt('TestPassword123'),
            'active' => true,
            'session_version' => 0,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        return $id;
    }

    private function createRole(string $code): string
    {
        $existingRole = DB::table('roles')
            ->where('code', $code)
            ->first();

        if ($existingRole) {
            return $existingRole->id;
        }

        $id = (string) Str::uuid();

        DB::table('roles')->insert([
            'id' => $id,
            'code' => $code,
        ]);

        return $id;
    }
}
