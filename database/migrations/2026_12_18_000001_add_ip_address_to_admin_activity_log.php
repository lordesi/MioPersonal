<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * "Registro attività": from where an action was done, to recognise a stolen
 * session. Empty for the older lines and for the commands run on the server.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('admin_activity_log', function (Blueprint $table) {
            $table->string('ip_address', 45)->nullable();
            $table->index(['action', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::table('admin_activity_log', function (Blueprint $table) {
            $table->dropIndex(['action', 'created_at']);
            $table->dropColumn('ip_address');
        });
    }
};
