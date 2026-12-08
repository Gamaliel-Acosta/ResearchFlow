<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            return;
        }

        DB::statement(
            'ALTER TABLE ai_usage_logs ADD CONSTRAINT ai_usage_logs_input_tokens_nonnegative_check '.
            'CHECK (input_tokens IS NULL OR input_tokens >= 0)'
        );
        DB::statement(
            'ALTER TABLE ai_usage_logs ADD CONSTRAINT ai_usage_logs_output_tokens_nonnegative_check '.
            'CHECK (output_tokens IS NULL OR output_tokens >= 0)'
        );
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            return;
        }

        DB::statement(
            'ALTER TABLE ai_usage_logs DROP CONSTRAINT IF EXISTS ai_usage_logs_output_tokens_nonnegative_check'
        );
        DB::statement(
            'ALTER TABLE ai_usage_logs DROP CONSTRAINT IF EXISTS ai_usage_logs_input_tokens_nonnegative_check'
        );
    }
};
