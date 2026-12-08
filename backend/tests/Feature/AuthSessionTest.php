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

    private string $frontendOrigin;

    protected function setUp(): void
    {
        parent::setUp();

        $this->frontendOrigin = config('cors.allowed_origins')[0]
            ?? 'http://localhost:5173';
        $frontend = parse_url($this->frontendOrigin);

        $this->assertIsArray($frontend);
        $this->assertArrayHasKey('host', $frontend);

        $statefulHost = $frontend['host']
            . (isset($frontend['port']) ? ':'.$frontend['port'] : '');

        $this->assertContains($statefulHost, config('sanctum.stateful'));
    }

    public function test_csrf_cookie_is_available_to_the_configured_frontend(): void
    {
        $this->withHeaders($this->frontendHeaders())
            ->get('/sanctum/csrf-cookie')
            ->assertNoContent()
            ->assertCookie('XSRF-TOKEN')
            ->assertHeader('Access-Control-Allow-Origin', $this->frontendOrigin)
            ->assertHeader('Access-Control-Allow-Credentials', 'true');
    }

    public function test_preflight_allows_credentialed_post_from_the_configured_frontend(): void
    {
        $this->withHeaders(array_merge($this->frontendHeaders(), [
            'Access-Control-Request-Method' => 'POST',
            'Access-Control-Request-Headers' => 'content-type,x-xsrf-token',
        ]))
            ->options('/api/login')
            ->assertNoContent()
            ->assertHeader('Access-Control-Allow-Origin', $this->frontendOrigin)
            ->assertHeader('Access-Control-Allow-Credentials', 'true');
    }

    public function test_active_user_can_login_with_roles_and_session_version(): void
    {
        $user = $this->createUser(true);

        $response = $this->withHeaders($this->frontendHeaders())
            ->postJson('/api/login', [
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
            ->withHeaders($this->frontendHeaders())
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
            ->withHeaders($this->frontendHeaders())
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

    private function frontendHeaders(): array
    {
        return [
            'Origin' => $this->frontendOrigin,
            'Referer' => rtrim($this->frontendOrigin, '/').'/',
        ];
    }
}
