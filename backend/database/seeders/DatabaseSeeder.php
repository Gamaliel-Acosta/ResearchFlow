<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    /**
     * Seed the application's database.
     */
    public function run(): void
    {
        $this->call([
            RoleSeeder::class,
            EvaluationRubricSeeder::class,
        ]);

        if (in_array(config('app.env'), ['local', 'testing'], true)) {
            $this->call([
                CreateSecondaryEvaluatorSeeder::class,
                AcademicDemoSeeder::class,
            ]);

            return;
        }

        if (
            config('app.env') === 'production'
            && config('demo.enabled') === true
        ) {
            $this->call(ProductionDemoSeeder::class);
        }
    }
}
