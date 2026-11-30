<?php

use App\Actions\Catalog\ImportMunicipalities;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Every Italian municipality, from the ISTAT list saved in
 * database/data/istat-comuni.csv: the deploy runs the migrations only.
 * The provincial capitals already there get their ISTAT code, and keep their
 * id and slug. Later lists: `php artisan municipalities:import {file}`.
 */
return new class extends Migration
{
    public function up(): void
    {
        // A new database (the tests too) has no cities yet: CitySeeder adds the capitals.
        if (! DB::table('cities')->exists()) {
            return;
        }

        app(ImportMunicipalities::class)(database_path('data/istat-comuni.csv'));
    }

    /** The municipalities stay: trainers and clients may have chosen them. */
    public function down(): void {}
};
