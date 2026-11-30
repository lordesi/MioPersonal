<?php

use App\Models\City;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * `cities` becomes the list of every Italian municipality (ISTAT, see
 * `php artisan municipalities:import`), not only the provincial capitals.
 * Same table and same ids, so the 8 tables that point to it don't change.
 * The coordinates stay for the capitals only: ISTAT doesn't give them.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('cities', function (Blueprint $table) {
            // "Codice Comune formato alfanumerico": 6 digits with the leading zeros, e.g. 001272.
            $table->string('istat_code', 6)->nullable()->unique();
            // e.g. "Monza e della Brianza": for the province pages.
            $table->string('province_name', 60)->nullable();
            // Lowercase, no accents nor apostrophes ("l aquila"): the autocomplete reads it.
            $table->string('search_name', 100)->nullable();
            $table->boolean('is_province_capital')->default(false);
            $table->index('province_code');
            $table->index('region');
        });

        Schema::table('cities', function (Blueprint $table) {
            $table->decimal('lat', 9, 6)->nullable()->change();
            $table->decimal('lng', 9, 6)->nullable()->change();
        });

        // A prefix search ("berg%") uses the index on PostgreSQL only with text_pattern_ops.
        if (DB::getDriverName() === 'pgsql') {
            DB::statement('CREATE INDEX cities_search_name_prefix_index ON cities (search_name text_pattern_ops)');
        } else {
            Schema::table('cities', fn (Blueprint $table) => $table->index('search_name', 'cities_search_name_prefix_index'));
        }

        // The cities already there: the capitals of database/data/cities.csv.
        DB::table('cities')->orderBy('id')->each(function (object $city) {
            DB::table('cities')->where('id', $city->id)->update([
                'search_name' => City::searchName($city->name),
                'is_province_capital' => true,
            ]);
        });
    }

    /** The coordinates stay optional: the municipalities added since have none. */
    public function down(): void
    {
        Schema::table('cities', function (Blueprint $table) {
            $table->dropIndex('cities_search_name_prefix_index');
            $table->dropIndex(['province_code']);
            $table->dropIndex(['region']);
            $table->dropUnique(['istat_code']);
            $table->dropColumn(['istat_code', 'province_name', 'search_name', 'is_province_capital']);
        });
    }
};
