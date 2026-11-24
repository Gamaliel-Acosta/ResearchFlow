<?php

namespace App\Providers;

use App\Models\Proposal;
use App\Models\ProposalRevision;
use App\Policies\ProposalPolicy;
use App\Policies\ProposalRevisionPolicy;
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
    }
}
