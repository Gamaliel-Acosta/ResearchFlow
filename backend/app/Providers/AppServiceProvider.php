<?php

namespace App\Providers;

use App\Models\Project;
use App\Models\ProjectEvidence;
use App\Models\ProjectTask;
use App\Models\Proposal;
use App\Models\ProposalDocument;
use App\Models\ProposalRevision;
use App\Policies\ProjectEvidencePolicy;
use App\Policies\ProjectPolicy;
use App\Policies\ProjectTaskPolicy;
use App\Policies\ProposalDocumentPolicy;
use App\Policies\ProposalPolicy;
use App\Policies\ProposalRevisionPolicy;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\RateLimiter;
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
        Gate::policy(ProposalDocument::class, ProposalDocumentPolicy::class);

        RateLimiter::for('assistant', function (Request $request) {
            $limit = max(1, (int) config('ai.rate_limit_per_minute', 10));

            return Limit::perMinute($limit)
                ->by($request->user()?->getAuthIdentifier() ?: $request->ip());
        });

        RateLimiter::for('assistant-global', function () {
            $limit = max(1, (int) config('ai.global_rate_limit_per_minute', 60));

            return Limit::perMinute($limit)->by('global');
        });
    }
}
