<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('proposals', function (Blueprint $table) {
            $table->uuid('institution_id')->nullable()->after('researcher_id');
            $table->foreign('institution_id')
                ->references('id')
                ->on('institutions')
                ->restrictOnDelete();
            $table->index(['institution_id', 'status']);
        });
    }

    public function down(): void
    {
        Schema::table('proposals', function (Blueprint $table) {
            $table->dropForeign(['institution_id']);
            $table->dropIndex(['institution_id', 'status']);
            $table->dropColumn('institution_id');
        });
    }
};
