<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Domaine J : paramètres propres à chaque institution (§13, API §18).
 * Une ligne par institution ; les valeurs absentes reprennent les réglages du serveur.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('institution_settings', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('institution_id')->unique()->constrained()->cascadeOnDelete();
            $table->jsonb('values')->nullable();
            $table->foreignUuid('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });

        if (DB::getDriverName() === 'pgsql') {
            DB::statement('ALTER TABLE institution_settings ENABLE ROW LEVEL SECURITY');
            DB::statement('ALTER TABLE institution_settings FORCE ROW LEVEL SECURITY');
            DB::statement(<<<'SQL'
                CREATE POLICY tenant_isolation ON institution_settings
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
        Schema::dropIfExists('institution_settings');
    }
};
