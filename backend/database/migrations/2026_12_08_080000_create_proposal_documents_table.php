<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('proposal_documents', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('proposal_id');
            $table->uuid('proposal_revision_id');
            $table->uuid('uploaded_by');
            $table->string('disk', 40);
            $table->string('storage_path', 500);
            $table->string('original_name', 255);
            $table->string('mime_type', 150);
            $table->unsignedBigInteger('size');
            $table->char('sha256', 64);
            $table->timestampsTz();

            $table->foreign('proposal_id')
                ->references('id')
                ->on('proposals')
                ->cascadeOnDelete();
            $table->foreign('proposal_revision_id')
                ->references('id')
                ->on('proposal_revisions')
                ->cascadeOnDelete();
            $table->foreign('uploaded_by')
                ->references('id')
                ->on('users')
                ->restrictOnDelete();
            $table->index(['proposal_revision_id', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('proposal_documents');
    }
};
