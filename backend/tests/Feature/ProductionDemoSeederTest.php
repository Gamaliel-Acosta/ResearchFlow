<?php

namespace Tests\Feature;

use App\Models\CoordinatorInstitution;
use App\Models\Evaluation;
use App\Models\EvaluationRubric;
use App\Models\Institution;
use App\Models\Project;
use App\Models\ProjectMembership;
use App\Models\Proposal;
use App\Models\ProposalRevision;
use App\Models\ProposalRevisionEvaluator;
use App\Models\Role;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Database\Seeders\ProductionDemoSeeder;
use Illuminate\Foundation\Http\Middleware\ValidateCsrfToken;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use RuntimeException;
use Tests\TestCase;

class ProductionDemoSeederTest extends TestCase
{
    use RefreshDatabase;

    private const PASSWORDS = [
        'admin' => 'demo-admin-password-long-test-only-01',
        'coordinator' => 'demo-coordinator-password-long-test-only-02',
        'researcher' => 'demo-researcher-password-long-test-only-03',
        'student' => 'demo-student-password-long-test-only-04',
        'evaluator' => 'demo-evaluator-password-long-test-only-05',
        'evaluator_secondary' => 'demo-evaluator-secondary-password-test-only-06',
    ];

    public function test_it_creates_related_demo_records_login_and_dashboard_metrics(): void
    {
        $this->assertSame('sqlite', config('database.default'));
        $this->assertSame(':memory:', config('database.connections.sqlite.database'));

        $this->authorizeProductionSeeding();
        $this->runDemoSeeder();

        $this->assertDatabaseCount('users', 6);
        $this->assertDatabaseCount('roles', 5);
        $this->assertDatabaseCount('institutions', 1);
        $this->assertDatabaseCount('proposals', 5);
        $this->assertDatabaseCount('proposal_revisions', 6);
        $this->assertDatabaseCount('evaluations', 5);
        $this->assertDatabaseCount('evaluation_responses', 30);
        $this->assertDatabaseCount('coordinator_decisions', 2);
        $this->assertDatabaseCount('projects', 1);
        $this->assertDatabaseCount('project_memberships', 2);
        $this->assertDatabaseCount('project_milestones', 2);
        $this->assertDatabaseCount('project_tasks', 6);
        $this->assertDatabaseCount('project_task_events', 6);
        $this->assertDatabaseCount('ai_conversations', 0);
        $this->assertDatabaseCount('ai_usage_logs', 0);

        foreach ([
            'admin' => Role::ADMIN,
            'coordinator' => Role::COORDINATOR,
            'researcher' => Role::RESEARCHER,
            'student' => Role::STUDENT,
            'evaluator' => Role::EVALUATOR,
            'evaluator_secondary' => Role::EVALUATOR,
        ] as $account => $role) {
            $demoUser = $this->demoUser($account);
            $this->assertTrue($demoUser->active);
            $this->assertSame([$role], $demoUser->roles()->pluck('code')->all());
        }

        $coordinator = $this->demoUser('coordinator');
        $institution = Institution::query()->firstOrFail();
        $this->assertTrue(
            CoordinatorInstitution::query()
                ->where('coordinator_id', $coordinator->id)
                ->where('institution_id', $institution->id)
                ->whereNull('revoked_at')
                ->exists()
        );

        $researcher = $this->demoUser('researcher');
        $proposal = Proposal::query()
            ->where('metadata->demo_key', 'agriculture')
            ->firstOrFail();
        $this->assertSame($researcher->id, $proposal->researcher_id);
        $this->assertSame($institution->id, $proposal->institution_id);
        $this->assertSame(2, $proposal->revisions()->count());
        $this->assertTrue($proposal->currentRevision->isSubmitted());

        $project = Project::query()->where('proposal_id', $proposal->id)->firstOrFail();
        $this->assertSame($proposal->current_revision_id, $project->source_revision_id);
        $this->assertSame($institution->id, $project->institution_id);
        $this->assertTrue(
            ProjectMembership::query()
                ->where('project_id', $project->id)
                ->where('user_id', $this->demoUser('student')->id)
                ->where('status', 'active')
                ->exists()
        );
        $this->assertSame(6, $project->tasks()->count());

        $this->withoutMiddleware(
            ValidateCsrfToken::class
        );
        $this->withHeaders([
            'Origin' => 'http://localhost:5173',
            'Referer' => 'http://localhost:5173',
        ])->postJson('/api/login', [
            'email' => 'demo-researcher@example.com',
            'password' => self::PASSWORDS['researcher'],
        ])->assertOk()
            ->assertJsonPath('user.roles.0', Role::RESEARCHER);

        $dashboard = $this->actingAs($researcher)
            ->withSession(['session_version' => (int) $researcher->session_version])
            ->getJson('/api/dashboard')
            ->assertOk();

        $this->assertSame(
            5,
            $this->metricValue($dashboard->json('data.metrics'), 'researcher_proposals')
        );
        $this->assertSame(
            1,
            $this->metricValue($dashboard->json('data.metrics'), 'researcher_active_projects')
        );
        $this->assertSame(
            2,
            $this->metricValue($dashboard->json('data.metrics'), 'researcher_completed_tasks')
        );

        $coordinatorDashboard = $this->actingAs($coordinator)
            ->withSession(['session_version' => (int) $coordinator->session_version])
            ->getJson('/api/dashboard')
            ->assertOk();
        $this->assertSame(
            1,
            $this->metricValue(
                $coordinatorDashboard->json('data.metrics'),
                'coordinator_decisions'
            )
        );
        $this->assertSame(
            1,
            $this->metricValue(
                $coordinatorDashboard->json('data.metrics'),
                'coordinator_pending_evaluations'
            )
        );

        $evaluator = $this->demoUser('evaluator');
        $evaluatorDashboard = $this->actingAs($evaluator)
            ->withSession(['session_version' => (int) $evaluator->session_version])
            ->getJson('/api/dashboard')
            ->assertOk();
        $this->assertSame(
            3,
            $this->metricValue($evaluatorDashboard->json('data.metrics'), 'evaluator_submitted')
        );

        $admin = $this->demoUser('admin');
        $adminDashboard = $this->actingAs($admin)
            ->withSession(['session_version' => (int) $admin->session_version])
            ->getJson('/api/dashboard')
            ->assertOk();
        $this->assertSame(
            6,
            $this->metricValue($adminDashboard->json('data.metrics'), 'admin_users')
        );
        $this->assertSame(
            5,
            $this->metricValue($adminDashboard->json('data.metrics'), 'admin_proposals')
        );
    }

    public function test_running_twice_is_idempotent_and_does_not_change_existing_users_or_passwords(): void
    {
        $this->authorizeProductionSeeding();
        $existing = User::query()->create([
            'name' => 'Real Researcher',
            'email' => 'real-researcher@example.org',
            'password_hash' => Hash::make('A real account password not for demos'),
            'active' => true,
        ]);
        $existingHash = $existing->password_hash;
        $existingInstitution = Institution::query()->create([
            'name' => 'Existing Institution',
            'code' => 'EXISTING-INSTITUTION',
            'is_active' => true,
        ]);
        $existingProposal = Proposal::query()->create([
            'researcher_id' => $existing->id,
            'institution_id' => $existingInstitution->id,
            'title' => 'Existing proposal',
            'description' => 'A record that must remain untouched.',
            'status' => Proposal::STATUS_DRAFT,
        ]);
        $existingRevision = ProposalRevision::query()->create([
            'proposal_id' => $existingProposal->id,
            'revision_number' => 1,
            'title' => $existingProposal->title,
            'description' => $existingProposal->description,
            'status' => ProposalRevision::STATUS_DRAFT,
        ]);
        $existingProposal->update(['current_revision_id' => $existingRevision->id]);
        $existingProject = Project::query()->create([
            'proposal_id' => $existingProposal->id,
            'source_revision_id' => $existingRevision->id,
            'institution_id' => $existingInstitution->id,
            'activated_by' => $existing->id,
            'title' => 'Existing project',
            'status' => Project::STATUS_ACTIVE,
            'activated_at' => now(),
        ]);
        $existingAssignment = ProposalRevisionEvaluator::query()->create([
            'proposal_revision_id' => $existingRevision->id,
            'evaluator_id' => $existing->id,
            'status' => 'completed',
            'assigned_by' => $existing->id,
            'assigned_at' => now(),
            'completed_at' => now(),
        ]);
        $existingRubric = EvaluationRubric::query()->create([
            'name' => 'Existing rubric',
            'description' => 'A preexisting rubric.',
            'version' => '1.0',
            'maximum_score' => 100,
            'is_active' => true,
        ]);
        $existingEvaluation = Evaluation::query()->create([
            'assignment_id' => $existingAssignment->id,
            'rubric_id' => $existingRubric->id,
            'status' => Evaluation::STATUS_SUBMITTED,
            'verdict' => 'favorable',
        ]);

        $this->runDemoSeeder();
        $seededUser = $this->demoUser('researcher');
        $seededPasswordHash = $seededUser->password_hash;
        $tables = [
            'users',
            'institutions',
            'coordinator_institutions',
            'proposals',
            'proposal_revisions',
            'proposal_revision_evaluators',
            'evaluations',
            'evaluation_responses',
            'coordinator_decisions',
            'projects',
            'project_memberships',
            'project_milestones',
            'project_tasks',
            'project_task_events',
        ];
        $counts = collect($tables)
            ->mapWithKeys(fn (string $table): array => [$table => \DB::table($table)->count()])
            ->all();

        $this->runDemoSeeder();

        $this->assertSame($counts, collect($tables)
            ->mapWithKeys(fn (string $table): array => [$table => \DB::table($table)->count()])
            ->all());
        $this->assertSame($existingHash, $existing->fresh()->password_hash);
        $this->assertDatabaseHas('proposals', ['id' => $existingProposal->id]);
        $this->assertDatabaseHas('evaluations', ['id' => $existingEvaluation->id]);
        $this->assertDatabaseHas('projects', ['id' => $existingProject->id]);
        $this->assertSame($seededPasswordHash, $seededUser->fresh()->password_hash);
        $this->assertTrue(Hash::check(
            self::PASSWORDS['researcher'],
            $seededUser->fresh()->password_hash
        ));
    }

    public function test_existing_account_collision_aborts_without_changing_or_partially_seeding(): void
    {
        $this->authorizeProductionSeeding();
        $adminRole = Role::query()->create(['code' => Role::ADMIN]);
        $existing = User::query()->create([
            'name' => 'Existing Administrator',
            'email' => 'demo-admin@example.com',
            'password_hash' => Hash::make('Existing secure password'),
            'active' => true,
        ]);
        $existing->roles()->attach($adminRole->id);
        $existingHash = $existing->password_hash;

        try {
            $this->runDemoSeeder();
            $this->fail('Expected an account collision to abort the seeder.');
        } catch (RuntimeException $exception) {
            $this->assertStringContainsString('no coincide', $exception->getMessage());
        }

        $this->assertSame($existingHash, $existing->fresh()->password_hash);
        $this->assertDatabaseCount('users', 1);
        $this->assertDatabaseCount('institutions', 0);
        $this->assertDatabaseCount('proposals', 0);
    }

    public function test_it_refuses_to_run_without_production_environment_or_explicit_authorization(): void
    {
        $this->authorizeProductionSeeding(false);
        try {
            $this->runDemoSeeder();
            $this->fail('Expected disabled authorization to abort the seeder.');
        } catch (RuntimeException $exception) {
            $this->assertStringContainsString('ENABLE_DEMO_SEEDING=true', $exception->getMessage());
        }

        config([
            'app.env' => 'testing',
            'demo.enabled' => true,
        ]);

        try {
            $this->runDemoSeeder();
            $this->fail('Expected a non-production environment to abort the seeder.');
        } catch (RuntimeException $exception) {
            $this->assertStringContainsString('APP_ENV=production', $exception->getMessage());
        }

        $this->assertDatabaseCount('users', 0);
        $this->assertDatabaseCount('proposals', 0);
    }

    public function test_it_validates_all_credentials_before_writing_any_records(): void
    {
        $this->authorizeProductionSeeding();
        config(['demo.accounts.evaluator_secondary.password' => null]);

        try {
            $this->runDemoSeeder();
            $this->fail('Expected missing credentials to abort the seeder.');
        } catch (RuntimeException $exception) {
            $this->assertStringContainsString(
                'DEMO_SECONDARY_EVALUATOR_PASSWORD',
                $exception->getMessage()
            );
        }

        $this->assertDatabaseCount('users', 0);
        $this->assertDatabaseCount('roles', 0);
        $this->assertDatabaseCount('institutions', 0);
        $this->assertDatabaseCount('proposals', 0);
    }

    public function test_database_seeder_skips_demo_records_in_production_without_opt_in(): void
    {
        config([
            'app.env' => 'production',
            'demo.enabled' => false,
        ]);

        $this->seed(DatabaseSeeder::class);

        $this->assertDatabaseCount('roles', count(Role::CODES));
        $this->assertDatabaseCount('users', 0);
        $this->assertDatabaseCount('institutions', 0);
        $this->assertDatabaseCount('proposals', 0);
    }

    public function test_database_seeder_runs_demo_records_only_with_production_opt_in(): void
    {
        $this->authorizeProductionSeeding();

        $this->seed(DatabaseSeeder::class);

        $this->assertDatabaseCount('users', 6);
        $this->assertDatabaseCount('proposals', 5);
        $this->assertDatabaseCount('projects', 1);
    }

    private function authorizeProductionSeeding(bool $enabled = true): void
    {
        config([
            'app.env' => 'production',
            'demo.enabled' => $enabled,
            'sanctum.stateful' => ['localhost:5173'],
            'demo.accounts' => collect(self::PASSWORDS)
                ->mapWithKeys(fn (string $password, string $key): array => [
                    $key => [
                        'email' => "demo-{$key}@example.com",
                        'password' => $password,
                    ],
                ])
                ->all(),
        ]);

        config([
            'demo.accounts.evaluator_secondary.email' => 'demo-evaluator-2@example.com',
        ]);
    }

    private function runDemoSeeder(): void
    {
        $this->seed(ProductionDemoSeeder::class);
    }

    private function demoUser(string $key): User
    {
        $email = $key === 'evaluator_secondary'
            ? 'demo-evaluator-2@example.com'
            : "demo-{$key}@example.com";

        return User::query()->where('email', $email)->firstOrFail();
    }

    private function metricValue(array $metrics, string $key): int
    {
        return collect($metrics)->firstWhere('key', $key)['value'];
    }
}
