<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Who opened each trainer and gym profile, day by day (App\Support\Stats):
 * one row per person, profile and Rome day, so that a period counts each
 * person once however many times they open the profile. `visitor` is a hash
 * (of the user id, or of the `mp_visitor` cookie for guests): never the id.
 * They take the place of trainer_profile_views and gym_profile_views, which
 * only had a counter per day.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('trainer_profile_visitors', function (Blueprint $table) {
            $table->foreignId('trainer_profile_id')->constrained()->cascadeOnDelete();
            $table->date('day');
            $table->char('visitor', 32);
            $table->primary(['trainer_profile_id', 'day', 'visitor']);
            $table->index('day');
        });

        Schema::create('gym_profile_visitors', function (Blueprint $table) {
            $table->foreignId('gym_profile_id')->constrained()->cascadeOnDelete();
            $table->date('day');
            $table->char('visitor', 32);
            $table->primary(['gym_profile_id', 'day', 'visitor']);
            $table->index('day');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('gym_profile_visitors');
        Schema::dropIfExists('trainer_profile_visitors');
    }
};
