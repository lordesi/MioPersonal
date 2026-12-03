<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * "Chi può prenotarti": off, nobody books online, not even the trainer's own
 * clients (the trainer still adds sessions by hand). On, accepts_new_clients
 * says whether new clients can too.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('trainer_profiles', function (Blueprint $table) {
            $table->boolean('accepts_bookings')->default(true)->after('visible_in_search');
        });
    }

    public function down(): void
    {
        Schema::table('trainer_profiles', function (Blueprint $table) {
            $table->dropColumn('accepts_bookings');
        });
    }
};
