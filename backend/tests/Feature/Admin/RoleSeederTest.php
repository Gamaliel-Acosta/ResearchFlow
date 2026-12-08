<?php

namespace Tests\Feature\Admin;

use App\Models\Role;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class RoleSeederTest extends TestCase
{
    use RefreshDatabase;

    public function test_role_seeder_creates_all_institutional_roles(): void
    {
        $this->seed(RoleSeeder::class);

        $this->assertEqualsCanonicalizing(
            Role::CODES,
            Role::query()->pluck('code')->all()
        );
        $this->assertDatabaseCount('roles', 5);
    }

    public function test_role_seeder_is_idempotent(): void
    {
        $this->seed(RoleSeeder::class);
        $this->seed(RoleSeeder::class);

        $this->assertDatabaseCount('roles', 5);

        foreach (Role::CODES as $code) {
            $this->assertDatabaseHas('roles', ['code' => $code]);
        }
    }

    public function test_database_seeder_initializes_roles_without_creating_users(): void
    {
        config([
            'app.env' => 'production',
            'demo.enabled' => false,
        ]);

        $this->seed(DatabaseSeeder::class);

        $this->assertEqualsCanonicalizing(
            Role::CODES,
            Role::query()->pluck('code')->all()
        );
        $this->assertSame(0, User::query()->count());
    }
}
