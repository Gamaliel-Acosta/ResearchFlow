<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('projects', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('code', 45)->unique();
            $table->uuid('proposal_id')->unique();
            $table->uuid('source_revision_id');
            $table->uuid('institution_id');
            $table->uuid('activated_by');
            $table->string('title', 255);
            $table->text('description')->nullable();
            $table->string('status', 20)->default('active');
            $table->timestampTz('activated_at');
            $table->timestampsTz();

            $table->foreign('proposal_id')->references('id')->on('proposals')->restrictOnDelete();
            $table->foreign('source_revision_id')->references('id')->on('proposal_revisions')->restrictOnDelete();
            $table->foreign('institution_id')->references('id')->on('institutions')->restrictOnDelete();
            $table->foreign('activated_by')->references('id')->on('users')->restrictOnDelete();
            $table->index(['institution_id', 'status']);
        });

        Schema::create('project_memberships', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('project_id');
            $table->uuid('user_id');
            $table->uuid('added_by');
            $table->timestampTz('joined_at');
            $table->string('status', 20)->default('active');
            $table->uuid('revoked_by')->nullable();
            $table->timestampTz('revoked_at')->nullable();
            $table->timestampsTz();

            $table->foreign('project_id')->references('id')->on('projects')->restrictOnDelete();
            $table->foreign('user_id')->references('id')->on('users')->restrictOnDelete();
            $table->foreign('added_by')->references('id')->on('users')->restrictOnDelete();
            $table->foreign('revoked_by')->references('id')->on('users')->restrictOnDelete();
            $table->index(['project_id', 'user_id', 'status']);
        });

        Schema::create('project_milestones', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('project_id');
            $table->uuid('created_by');
            $table->string('title', 180);
            $table->text('description')->nullable();
            $table->date('target_date')->nullable();
            $table->timestampsTz();

            $table->foreign('project_id')->references('id')->on('projects')->restrictOnDelete();
            $table->foreign('created_by')->references('id')->on('users')->restrictOnDelete();
            $table->unique(['project_id', 'id']);
            $table->index(['project_id', 'target_date']);
        });

        Schema::create('project_tasks', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('project_id');
            $table->uuid('milestone_id')->nullable();
            $table->uuid('assigned_to');
            $table->uuid('created_by');
            $table->string('title', 180);
            $table->text('description')->nullable();
            $table->string('priority', 20)->default('medium');
            $table->string('status', 20)->default('todo');
            $table->date('due_date')->nullable();
            $table->timestampsTz();

            $table->foreign('project_id')->references('id')->on('projects')->restrictOnDelete();
            $table->foreign(['project_id', 'milestone_id'])
                ->references(['project_id', 'id'])
                ->on('project_milestones')
                ->restrictOnDelete();
            $table->foreign('assigned_to')->references('id')->on('users')->restrictOnDelete();
            $table->foreign('created_by')->references('id')->on('users')->restrictOnDelete();
            $table->unique(['project_id', 'id']);
            $table->index(['project_id', 'assigned_to', 'status']);
            $table->index(['milestone_id', 'due_date']);
        });

        Schema::create('project_task_events', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('task_id');
            $table->uuid('actor_id');
            $table->string('action', 30);
            $table->json('changes')->nullable();
            $table->timestampTz('created_at');

            $table->foreign('task_id')->references('id')->on('project_tasks')->restrictOnDelete();
            $table->foreign('actor_id')->references('id')->on('users')->restrictOnDelete();
            $table->index(['task_id', 'created_at']);
        });

        Schema::create('project_evidences', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('project_id');
            $table->uuid('task_id');
            $table->uuid('uploaded_by');
            $table->string('classification', 20);
            $table->string('disk', 40);
            $table->string('storage_path', 500);
            $table->string('original_name', 255);
            $table->string('mime_type', 150);
            $table->unsignedBigInteger('size');
            $table->char('sha256', 64);
            $table->text('description')->nullable();
            $table->timestampTz('uploaded_at');
            $table->timestampsTz();

            $table->foreign('project_id')->references('id')->on('projects')->restrictOnDelete();
            $table->foreign(['project_id', 'task_id'])
                ->references(['project_id', 'id'])
                ->on('project_tasks')
                ->restrictOnDelete();
            $table->foreign('uploaded_by')->references('id')->on('users')->restrictOnDelete();
            $table->index(['project_id', 'classification', 'uploaded_at']);
            $table->index(['task_id', 'uploaded_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('project_evidences');
        Schema::dropIfExists('project_task_events');
        Schema::dropIfExists('project_tasks');
        Schema::dropIfExists('project_milestones');
        Schema::dropIfExists('project_memberships');
        Schema::dropIfExists('projects');
    }
};
