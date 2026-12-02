<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * "Pausa tra sedute" is gone: a session takes its time until it ends. The
 * sessions still to come kept the old break in `blocked_until`; it ends
 * with them now, so the time after them is free to book. Only shorter
 * ranges: the exclusion constraint can't fail.
 *
 * The column `trainer_profiles.break_minutes` is no longer read: it goes in
 * a later migration, once this code is online.
 */
return new class extends Migration
{
    public function up(): void
    {
        DB::table('bookings')
            ->where('ends_at', '>', now())
            ->whereColumn('blocked_until', '>', 'ends_at')
            ->update(['blocked_until' => DB::raw('ends_at')]);
    }

    public function down(): void
    {
        // The old breaks aren't kept: nothing to put back.
    }
};
