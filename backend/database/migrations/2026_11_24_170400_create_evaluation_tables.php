<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('evaluation_rubrics', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('name', 180);
            $table->text('description');
            $table->string('version', 20);
            $table->decimal('maximum_score', 5, 2);
            $table->boolean('is_active')->default(false);
            $table->timestampsTz();

            $table->unique(['name', 'version']);
        });

        Schema::create('evaluation_criteria', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('rubric_id');
            $table->string('name', 180);
            $table->text('description');
            $table->decimal('weight', 5, 2);
            $table->unsignedSmallInteger('position');
            $table->json('descriptors');
            $table->timestampsTz();

            $table->foreign('rubric_id')->references('id')->on('evaluation_rubrics')->restrictOnDelete();
            $table->unique(['rubric_id', 'position']);
            $table->unique(['rubric_id', 'name']);
        });

        Schema::create('evaluations', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('assignment_id')->unique();
            $table->uuid('rubric_id');
            $table->string('status', 20)->default('draft');
            $table->decimal('calculated_score', 5, 2)->nullable();
            $table->string('suggested_verdict', 30)->nullable();
            $table->string('verdict', 30)->nullable();
            $table->text('verdict_justification')->nullable();
            $table->text('general_comments')->nullable();
            $table->timestampTz('submitted_at')->nullable();
            $table->timestampsTz();

            $table->foreign('assignment_id')
                ->references('id')
                ->on('proposal_revision_evaluators')
                ->restrictOnDelete();
            $table->foreign('rubric_id')
                ->references('id')
                ->on('evaluation_rubrics')
                ->restrictOnDelete();
        });

        Schema::create('evaluation_responses', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('evaluation_id');
            $table->uuid('criterion_id');
            $table->unsignedTinyInteger('score');
            $table->text('observations')->nullable();
            $table->timestampsTz();

            $table->foreign('evaluation_id')->references('id')->on('evaluations')->cascadeOnDelete();
            $table->foreign('criterion_id')->references('id')->on('evaluation_criteria')->restrictOnDelete();
            $table->unique(['evaluation_id', 'criterion_id']);
        });

        Schema::create('coordinator_decisions', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('proposal_id');
            $table->uuid('revision_id');
            $table->uuid('coordinator_id');
            $table->unsignedInteger('decision_number');
            $table->string('decision', 30);
            $table->text('observations')->nullable();
            $table->timestampTz('decided_at');
            $table->timestampsTz();

            $table->foreign('proposal_id')->references('id')->on('proposals')->restrictOnDelete();
            $table->foreign('revision_id')->references('id')->on('proposal_revisions')->restrictOnDelete();
            $table->foreign('coordinator_id')->references('id')->on('users')->restrictOnDelete();
            $table->unique(['proposal_id', 'revision_id', 'decision_number']);
            $table->index(['proposal_id', 'revision_id', 'decided_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('coordinator_decisions');
        Schema::dropIfExists('evaluation_responses');
        Schema::dropIfExists('evaluations');
        Schema::dropIfExists('evaluation_criteria');
        Schema::dropIfExists('evaluation_rubrics');
    }
};
