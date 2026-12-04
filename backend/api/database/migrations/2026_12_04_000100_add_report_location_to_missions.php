<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Géolocalisation facultative des missions (§31) : position relevée par le téléphone
 * du chef de mission, avec son accord explicite, au moment où il envoie son rapport.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('operational_missions', function (Blueprint $table) {
            $table->decimal('report_latitude', 9, 6)->nullable();
            $table->decimal('report_longitude', 9, 6)->nullable();
            $table->unsignedInteger('report_location_accuracy')->nullable();
            $table->timestamp('report_location_captured_at')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('operational_missions', function (Blueprint $table) {
            $table->dropColumn(['report_latitude', 'report_longitude', 'report_location_accuracy', 'report_location_captured_at']);
        });
    }
};
