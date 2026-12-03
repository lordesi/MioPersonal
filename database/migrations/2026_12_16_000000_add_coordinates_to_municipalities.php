<?php

use App\Actions\Catalog\ImportMunicipalityCoordinates;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * The center of every municipality (database/data/municipality-coordinates.csv),
 * for "Usa la mia posizione": only data, the columns lat and lng are already
 * there. The capitals keep their coordinates.
 */
return new class extends Migration
{
    public function up(): void
    {
        // A new database (the tests too) has no municipalities yet: DatabaseSeeder adds them.
        if (! DB::table('cities')->whereNotNull('istat_code')->exists()) {
            return;
        }

        app(ImportMunicipalityCoordinates::class)();
    }

    /** The coordinates stay: they hurt nobody. */
    public function down(): void {}
};
