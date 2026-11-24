<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('proposal_revision_evaluators', function (Blueprint $table) {
            $table->uuid('proposal_revision_id');
            $table->uuid('evaluator_id');

            $table->primary(['proposal_revision_id', 'evaluator_id']);

            $table->foreign('proposal_revision_id')
                ->references('id')
                ->on('proposal_revisions')
                ->cascadeOnDelete();
            $table->foreign('evaluator_id')
                ->references('id')
                ->on('users')
                ->cascadeOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('proposal_revision_evaluators');
    }
};
