<?php

namespace App\Actions\Catalog;

use App\Models\City;
use App\Support\CatalogOptions;
use Illuminate\Support\Facades\DB;
use RuntimeException;

/**
 * The center of every municipality, from database/data/municipality-coordinates.csv
 * (istat_code,lat,lng; from Wikidata, CC0): "Usa la mia posizione" finds the
 * municipality where the user is, not only the closest provincial capital.
 * ISTAT gives no coordinates, so they come in a file of their own.
 *
 * Only the municipalities without coordinates get them: the capitals keep the
 * ones of database/data/cities.csv and the team's corrections stay. Safe to
 * run again.
 */
final class ImportMunicipalityCoordinates
{
    private const CHUNK = 500;

    /** @return int the municipalities that got their coordinates */
    public function __invoke(?string $path = null): int
    {
        $path ??= database_path('data/municipality-coordinates.csv');
        $file = is_file($path) ? fopen($path, 'r') : false;

        if ($file === false) {
            throw new RuntimeException("Can't read {$path}.");
        }

        fgetcsv($file, escape: '');
        $points = [];

        while (($line = fgetcsv($file, escape: '')) !== false) {
            if (count($line) < 3 || preg_match('/^\d{6}$/', (string) $line[0]) !== 1) {
                continue;
            }

            $points[(string) $line[0]] = [(float) $line[1], (float) $line[2]];
        }

        fclose($file);

        $updated = 0;

        DB::transaction(function () use ($points, &$updated) {
            foreach (array_chunk($points, self::CHUNK, true) as $chunk) {
                $cities = City::query()
                    ->whereIn('istat_code', array_keys($chunk))
                    ->where(fn ($missing) => $missing->whereNull('lat')->orWhereNull('lng'))
                    ->get(['id', 'istat_code']);

                foreach ($cities as $city) {
                    [$lat, $lng] = $chunk[(string) $city->istat_code];
                    City::query()->whereKey($city->id)->update(['lat' => $lat, 'lng' => $lng]);
                    $updated++;
                }
            }
        });

        if ($updated > 0) {
            CatalogOptions::flush();
        }

        return $updated;
    }
}
