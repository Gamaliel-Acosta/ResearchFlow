<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class RoleSeeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        $roles = [
            'researcher',
            'student',
            'coordinator',
            'evaluator',
            'admin',
        ];

        foreach ($roles as $code) {
            $exists = DB::table('roles')
                ->where('code', $code)
                ->exists();

            if (!$exists) {
                DB::table('roles')->insert([
                    'id' => (string) Str::uuid(),
                    'code' => $code,
                ]);
            }
        }
    }
}
