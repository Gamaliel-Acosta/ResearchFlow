<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('proposals', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('researcher_id');
            $table->uuid('current_revision_id')->nullable();
            $table->string('title', 180);
            $table->text('description')->nullable();
            $table->string('category', 120)->nullable();
            $table->json('metadata')->nullable();
            $table->string('status', 20)->default('draft');
            $table->timestampTz('submitted_at')->nullable();
            $table->timestampsTz();

            $table->foreign('researcher_id')
                ->references('id')
                ->on('users')
                ->restrictOnDelete();

            $table->index(['researcher_id', 'status']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('proposals');
    }
};
