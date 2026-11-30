<?php

namespace Database\Seeders;

use App\Models\City;
use Illuminate\Database\Seeder;
use RuntimeException;

/**
 * The provincial capitals from database/data/cities.csv: names, ISTAT codes
 * and provinces from the official ISTAT list, coordinates from Wikidata. Enough
 * for the tests; every other municipality comes from `php artisan
 * municipalities:import` (DatabaseSeeder runs it for the local database).
 * Safe to run again: existing cities are updated, none is duplicated.
 */
class CitySeeder extends Seeder
{
    public function run(): void
    {
        $file = fopen(database_path('data/cities.csv'), 'r');

        if ($file === false) {
            throw new RuntimeException('database/data/cities.csv is missing.');
        }

        $header = array_map(
            fn (?string $column) => $column ?? throw new RuntimeException('database/data/cities.csv: a column has no name.'),
            fgetcsv($file, escape: '') ?: [],
        );
        $now = now();
        $rows = [];

        while (($line = fgetcsv($file, escape: '')) !== false) {
            /** @var array{istat_code: string, name: string, province_code: string, province_name: string, region: string, lat: string, lng: string} $city */
            $city = array_combine($header, $line);

            $rows[] = [
                'istat_code' => $city['istat_code'],
                'name' => $city['name'],
                'slug' => City::slugFor($city['name']),
                'province_code' => $city['province_code'],
                'province_name' => $city['province_name'],
                'region' => $city['region'],
                'search_name' => City::searchName($city['name']),
                'is_province_capital' => true,
                'lat' => $city['lat'],
                'lng' => $city['lng'],
                'is_active' => true,
                'created_at' => $now,
                'updated_at' => $now,
            ];
        }

        fclose($file);

        City::upsert($rows, ['slug'], ['istat_code', 'name', 'province_code', 'province_name', 'region', 'search_name', 'is_province_capital', 'lat', 'lng', 'updated_at']);
    }
}
