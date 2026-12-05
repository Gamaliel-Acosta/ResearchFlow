<?php

namespace App\Providers;

use App\Models\Proposal;
use App\Models\ProposalRevision;
use App\Models\Project;
use App\Models\ProjectEvidence;
use App\Models\ProjectTask;
use App\Policies\ProposalPolicy;
use App\Policies\ProposalRevisionPolicy;
use App\Policies\ProjectEvidencePolicy;
use App\Policies\ProjectPolicy;
use App\Policies\ProjectTaskPolicy;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        Gate::policy(Proposal::class, ProposalPolicy::class);
        Gate::policy(ProposalRevision::class, ProposalRevisionPolicy::class);
        Gate::policy(Project::class, ProjectPolicy::class);
        Gate::policy(ProjectTask::class, ProjectTaskPolicy::class);
        Gate::policy(ProjectEvidence::class, ProjectEvidencePolicy::class);
    }
}
