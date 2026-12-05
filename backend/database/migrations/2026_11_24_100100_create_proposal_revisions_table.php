<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('proposal_revisions', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('proposal_id');
            $table->uuid('parent_revision_id')->nullable();
            $table->unsignedInteger('revision_number');
            $table->string('title', 180);
            $table->text('description')->nullable();
            $table->string('category', 120)->nullable();
            $table->json('metadata')->nullable();
            $table->string('status', 20)->default('draft');
            $table->timestampTz('submitted_at')->nullable();
            $table->timestampsTz();

            $table->foreign('proposal_id')
                ->references('id')
                ->on('proposals')
                ->cascadeOnDelete();
            $table->unique(['proposal_id', 'revision_number']);
            $table->index(['proposal_id', 'status']);
        });

        Schema::table('proposal_revisions', function (Blueprint $table) {
            $table->foreign('parent_revision_id')
                ->references('id')
                ->on('proposal_revisions')
                ->restrictOnDelete();
        });

        Schema::table('proposals', function (Blueprint $table) {
            $table->foreign('current_revision_id')
                ->references('id')
                ->on('proposal_revisions')
                ->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('proposals', function (Blueprint $table) {
            $table->dropForeign(['current_revision_id']);
        });
        Schema::dropIfExists('proposal_revisions');
    }
};
