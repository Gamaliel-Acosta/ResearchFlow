<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;
use Illuminate\Session\Middleware\StartSession;
use Illuminate\Support\Str;
use Tests\TestCase;

class SessionVersionMiddlewareTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        Route::get('/api/session-version-test', function () {
            return response()->json([
                'message' => 'Acceso permitido.',
            ]);
        })->middleware([
            StartSession::class,
            'auth:sanctum',
            'session.version',
        ]);
    }

    public function test_valid_session_version_allows_access(): void
    {
        $user = $this->createUser();

        $this->actingAs($user)
            ->withSession([
                'session_version' => 0,
            ])
            ->getJson('/api/session-version-test')
            ->assertOk()
            ->assertJson([
                'message' => 'Acceso permitido.',
            ]);
    }

    public function test_mismatched_session_version_revokes_access(): void
    {
        $user = $this->createUser(sessionVersion: 2);

        $this->actingAs($user)
            ->withSession([
                'session_version' => 1,
            ])
            ->getJson('/api/session-version-test')
            ->assertUnauthorized()
            ->assertJson([
                'message' => 'La sesión ha sido revocada. Inicia sesión nuevamente.',
            ]);
    }

    public function test_missing_session_version_revokes_access(): void
    {
        $user = $this->createUser();

        $this->actingAs($user)
            ->getJson('/api/session-version-test')
            ->assertUnauthorized()
            ->assertJson([
                'message' => 'La sesión ha sido revocada. Inicia sesión nuevamente.',
            ]);
    }

    public function test_inactive_user_cannot_access(): void
    {
        $user = $this->createUser(active: false);

        $this->actingAs($user)
            ->withSession([
                'session_version' => 0,
            ])
            ->getJson('/api/session-version-test')
            ->assertForbidden()
            ->assertJson([
                'message' => 'La cuenta está desactivada.',
            ]);
    }

    public function test_role_change_revokes_previous_session_access(): void
    {
        $user = $this->createUser();

        $this->createRole('student');

        // Simulate the session established before the role change.
        $oldSessionVersion = 0;

        // Change the user's roles, which increments session_version.
        $user->assignRoles(['student']);

        $this->assertSame(1, $user->session_version);

        // Attempt to access using the old session version.
        $this->actingAs($user)
            ->withSession([
                'session_version' => $oldSessionVersion,
            ])
            ->getJson('/api/session-version-test')
            ->assertUnauthorized()
            ->assertJson([
                'message' => 'La sesión ha sido revocada. Inicia sesión nuevamente.',
            ]);
    }

    private function createUser(
        int $sessionVersion = 0,
        bool $active = true
    ): User {
        $userId = (string) Str::uuid();

        DB::table('users')->insert([
            'id' => $userId,
            'name' => 'Test User',
            'email' => Str::uuid() . '@example.com',
            'password_hash' => bcrypt('TestPassword123!'),
            'active' => $active,
            'session_version' => $sessionVersion,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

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

        $id = (string) Str::uuid();

        DB::table('roles')->insert([
            'id' => $id,
            'code' => $code,
        ]);

        return $id;
    }
}
