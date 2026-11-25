<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('proposal_revision_evaluators', function (Blueprint $table) {
            $table->uuid('id')->nullable();
            $table->string('status', 20)->default('assigned');
            $table->uuid('assigned_by')->nullable();
            $table->timestampTz('assigned_at')->nullable();
            $table->timestampTz('completed_at')->nullable();
            $table->uuid('cancelled_by')->nullable();
            $table->timestampTz('cancelled_at')->nullable();
            $table->string('cancellation_reason', 500)->nullable();
        });

        DB::table('proposal_revision_evaluators')
            ->orderBy('proposal_revision_id')
            ->orderBy('evaluator_id')
            ->chunk(100, function ($assignments): void {
                foreach ($assignments as $assignment) {
                    DB::table('proposal_revision_evaluators')
                        ->where('proposal_revision_id', $assignment->proposal_revision_id)
                        ->where('evaluator_id', $assignment->evaluator_id)
                        ->update([
                            'id' => (string) Str::uuid(),
                            'assigned_at' => now(),
                        ]);
                }
            });

        Schema::table('proposal_revision_evaluators', function (Blueprint $table) {
            $table->dropPrimary(['proposal_revision_id', 'evaluator_id']);
            $table->uuid('id')->nullable(false)->change();
            $table->primary('id');
            $table->foreign('assigned_by')->references('id')->on('users')->restrictOnDelete();
            $table->foreign('cancelled_by')->references('id')->on('users')->restrictOnDelete();
            $table->index(['proposal_revision_id', 'evaluator_id', 'status'], 'proposal_revision_evaluator_status_index');
            $table->index(['evaluator_id', 'status'], 'evaluator_assignment_status_index');
        });
    }

    public function down(): void
    {
        $hasReassignments = DB::table('proposal_revision_evaluators')
            ->select('proposal_revision_id', 'evaluator_id')
            ->groupBy('proposal_revision_id', 'evaluator_id')
            ->havingRaw('COUNT(*) > 1')
            ->exists();

        if ($hasReassignments) {
            throw new RuntimeException(
                'Cannot restore the composite assignment key while assignment history contains reassignments.'
            );
        }

        Schema::table('proposal_revision_evaluators', function (Blueprint $table) {
            $table->dropForeign(['assigned_by']);
            $table->dropForeign(['cancelled_by']);
            $table->dropPrimary(['id']);
            $table->primary(['proposal_revision_id', 'evaluator_id']);
            $table->dropIndex('proposal_revision_evaluator_status_index');
            $table->dropIndex('evaluator_assignment_status_index');
            $table->dropColumn([
                'id',
                'status',
                'assigned_by',
                'assigned_at',
                'completed_at',
                'cancelled_by',
                'cancelled_at',
                'cancellation_reason',
            ]);
        });
    }
};
