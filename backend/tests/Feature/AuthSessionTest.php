<?php

namespace Tests\Feature;

use App\Models\Role;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class AuthSessionTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        config([
            'sanctum.stateful' => ['localhost:5173'],
        ]);
    }

    public function test_active_user_can_login_with_roles_and_session_version(): void
    {
        $user = $this->createUser(true);

        $response = $this->withHeaders([
            'Origin' => 'http://localhost:5173',
            'Referer' => 'http://localhost:5173',
        ])->postJson('/api/login', [
            'email' => $user->email,
            'password' => 'TestPassword123!',
        ])
            ->assertOk()
            ->assertJsonPath('user.id', $user->id);

        $this->assertEqualsCanonicalizing(
            ['researcher', 'student'],
            $response->json('user.roles')
        );

        $response->assertSessionHas('session_version', 0);
    }

    public function test_disabled_user_cannot_login(): void
    {
        $user = $this->createUser(false);

        $this->postJson('/api/login', [
            'email' => $user->email,
            'password' => 'TestPassword123!',
        ])
            ->assertUnauthorized()
            ->assertJson([
                'message' => 'Credenciales incorrectas.',
            ]);
    }

    public function test_me_requires_an_authenticated_active_session(): void
    {
        $user = $this->createUser(true);

        $this->actingAs($user)
            ->withSession([
                'session_version' => 0,
            ])
            ->withHeaders([
                'Origin' => 'http://localhost:5173',
                'Referer' => 'http://localhost:5173',
            ])
            ->getJson('/api/me')
            ->assertOk()
            ->assertJsonPath('user.id', $user->id);
    }

    public function test_logout_invalidates_the_session(): void
    {
        $user = $this->createUser(true);

        $this->actingAs($user)
            ->withSession([
                'session_version' => 0,
            ])
            ->withHeaders([
                'Origin' => 'http://localhost:5173',
                'Referer' => 'http://localhost:5173',
            ])
            ->postJson('/api/logout')
            ->assertOk()
            ->assertJson([
                'message' => 'Sesión cerrada correctamente.',
            ]);

        $this->getJson('/api/me')->assertUnauthorized();
    }

    private function createUser(bool $active): User
    {
        $user = User::create([
            'name' => 'Auth Test User',
            'email' => $active
                ? 'active-auth@example.com'
                : 'disabled-auth@example.com',
            'password_hash' => Hash::make('TestPassword123!'),
            'active' => $active,
        ]);

        $researcher = Role::query()->firstOrCreate([
            'code' => Role::RESEARCHER,
        ]);
        $student = Role::query()->firstOrCreate([
            'code' => Role::STUDENT,
        ]);

        $user->roles()->sync([
            $researcher->id,
            $student->id,
        ]);

        return $user->refresh();
    }
}
