<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('task_attachments', function (Blueprint $table) {
            // clean | pending (antivirus indisponible au dépôt, à analyser) | skipped (analyse désactivée).
            // Les fichiers déposés avant l'antivirus sont « skipped » : la commande attachments:scan-pending --all les analyse.
            $table->string('scan_status', 20)->default('skipped');
            $table->timestamp('scanned_at')->nullable();
            $table->index('scan_status');
        });
    }

    public function down(): void
    {
        Schema::table('task_attachments', function (Blueprint $table) {
            $table->dropIndex(['scan_status']);
            $table->dropColumn(['scan_status', 'scanned_at']);
        });
    }
};
