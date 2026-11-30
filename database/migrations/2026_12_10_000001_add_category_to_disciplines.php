<?php

use Database\Seeders\DisciplineSeeder;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * The disciplines get a category ("Forza", "Combattimento"…) for the grouped
 * menus, and the list grows (see DisciplineSeeder). A database that already has
 * the disciplines (production) gets the new ones here, since the deploy doesn't
 * run the seeders; the names the team changed stay as they are.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('disciplines', function (Blueprint $table) {
            // One of App\Models\Discipline::CATEGORIES; null = "Altro".
            $table->string('category', 40)->nullable();
        });

        // An empty table (a new database, the tests) is filled by the seeders.
        if (DB::table('disciplines')->exists()) {
            (new DisciplineSeeder)->run();
        }
    }

    public function down(): void
    {
        Schema::table('disciplines', function (Blueprint $table) {
            $table->dropColumn('category');
        });
    }
};
