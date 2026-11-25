<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('coordinator_institutions', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('coordinator_id');
            $table->uuid('institution_id');
            $table->uuid('assigned_by');
            $table->timestampTz('assigned_at');
            $table->uuid('revoked_by')->nullable();
            $table->timestampTz('revoked_at')->nullable();
            $table->timestampsTz();

            $table->foreign('coordinator_id')->references('id')->on('users')->restrictOnDelete();
            $table->foreign('institution_id')->references('id')->on('institutions')->restrictOnDelete();
            $table->foreign('assigned_by')->references('id')->on('users')->restrictOnDelete();
            $table->foreign('revoked_by')->references('id')->on('users')->restrictOnDelete();

            $table->index(['coordinator_id', 'institution_id', 'revoked_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('coordinator_institutions');
    }
};
