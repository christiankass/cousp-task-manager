<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Listes de contrôle des tâches (C5, C6 du cahier des charges) et mentions « @ »
 * dans les commentaires (§4.7 : notification d'une nouvelle mention).
 */
return new class extends Migration
{
    private const TABLES = ['task_checklists', 'task_checklist_items'];

    public function up(): void
    {
        Schema::create('task_checklists', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('institution_id');
            $table->uuid('task_id');
            $table->string('title', 255);
            // Obligatoire : tous les éléments doivent être cochés avant la soumission pour validation.
            $table->boolean('is_required')->default(false);
            $table->unsignedInteger('position')->default(0);
            $table->foreignUuid('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->foreign('institution_id')->references('id')->on('institutions')->cascadeOnDelete();
            $table->foreign(['institution_id', 'task_id'])->references(['institution_id', 'id'])->on('tasks')->cascadeOnDelete();
            $table->index(['task_id', 'position']);
        });

        Schema::create('task_checklist_items', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('institution_id');
            $table->foreignUuid('checklist_id')->constrained('task_checklists')->cascadeOnDelete();
            $table->string('title', 500);
            $table->boolean('is_completed')->default(false);
            $table->foreignUuid('completed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('completed_at')->nullable();
            $table->unsignedInteger('position')->default(0);
            $table->timestamps();

            $table->foreign('institution_id')->references('id')->on('institutions')->cascadeOnDelete();
            $table->index(['checklist_id', 'position']);
        });

        Schema::table('task_comments', function (Blueprint $table) {
            // Identifiants des personnes mentionnées avec « @ » (notifiées).
            $table->json('mentions')->nullable();
        });

        if (DB::getDriverName() !== 'pgsql') {
            return;
        }

        foreach (self::TABLES as $table) {
            DB::statement("ALTER TABLE {$table} ENABLE ROW LEVEL SECURITY");
            DB::statement("ALTER TABLE {$table} FORCE ROW LEVEL SECURITY");
            DB::statement(<<<SQL
                CREATE POLICY tenant_isolation ON {$table}
                USING (
                    current_setting('app.bypass_rls', true) = 'on'
                    OR institution_id::text = current_setting('app.institution_id', true)
                )
                WITH CHECK (
                    current_setting('app.bypass_rls', true) = 'on'
                    OR institution_id::text = current_setting('app.institution_id', true)
                )
            SQL);
        }
    }

    public function down(): void
    {
        Schema::table('task_comments', function (Blueprint $table) {
            $table->dropColumn('mentions');
        });
        Schema::dropIfExists('task_checklist_items');
        Schema::dropIfExists('task_checklists');
    }
};
