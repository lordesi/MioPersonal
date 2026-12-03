<?php

namespace App\Support;

use App\Models\City;

/**
 * The autocomplete of the city fields (/api/municipalities?q=…): the active
 * municipalities whose name, or a word of it, starts with the text. Case,
 * accents and apostrophes don't count ("forli" finds Forlì, "aquila" finds
 * L'Aquila). Most relevant first: the same name, then names starting with
 * the text (or a capital with a word starting so), then a word of the name;
 * among equals the provincial capitals, then the shorter names.
 *
 * `cities.search_name` holds the name written the same way; on PostgreSQL its
 * text_pattern_ops index serves the prefix search.
 */
final class MunicipalitySearch
{
    public const MIN_LENGTH = 2;

    public const DEFAULT_LIMIT = 10;

    public const MAX_LIMIT = 20;

    /**
     * @return list<array{istat_code: string|null, slug: string, name: string, province_code: string, label: string}>
     */
    public static function search(string $text, int $limit = self::DEFAULT_LIMIT): array
    {
        // Only letters, digits and spaces are left: nothing to escape for LIKE.
        $term = City::searchName($text);
        $limit = max(1, min(self::MAX_LIMIT, $limit));

        if (mb_strlen($term) < self::MIN_LENGTH) {
            return [];
        }

        return CatalogOptions::remember("municipalities.{$limit}.".md5($term), fn () => self::format(City::query()
            ->active()
            ->where(fn ($match) => $match->where('search_name', 'like', "{$term}%")->orWhere('search_name', 'like', "% {$term}%"))
            // A capital found by a word of its name counts as starting so: "aquila" → L'Aquila first.
            ->orderByRaw('case when search_name = ? then 0 when search_name like ? or is_province_capital = ? then 1 else 2 end', [$term, "{$term}%", true])
            ->orderByDesc('is_province_capital')
            ->orderByRaw('length(name)')
            ->orderBy('name')
            ->limit($limit)
            ->get(['istat_code', 'slug', 'name', 'province_code'])));
    }

    /** Half the side of the square searched first around the position, in degrees (~30 km). */
    private const NEAR_DEGREES = 0.3;

    /**
     * "Usa la mia posizione": the active municipality whose center is the
     * closest to the point. Only the municipalities in a square around it are
     * compared; none there (at sea, abroad) gives null.
     *
     * @return array{istat_code: string|null, slug: string, name: string, province_code: string, label: string}|null
     */
    public static function nearest(float $lat, float $lng): ?array
    {
        // Longitude degrees are shorter in the north: the square stays about as wide as tall.
        $lngDegrees = self::NEAR_DEGREES / max(0.2, cos(deg2rad($lat)));

        $closest = City::query()
            ->active()
            ->whereBetween('lat', [$lat - self::NEAR_DEGREES, $lat + self::NEAR_DEGREES])
            ->whereBetween('lng', [$lng - $lngDegrees, $lng + $lngDegrees])
            ->get(['istat_code', 'slug', 'name', 'province_code', 'lat', 'lng'])
            ->sortBy(fn (City $city) => self::distanceKm($lat, $lng, (float) $city->lat, (float) $city->lng))
            ->first();

        return $closest === null ? null : self::format([$closest])[0];
    }

    /** Straight-line distance in km (haversine), as lib/geo.ts in the browser. */
    private static function distanceKm(float $fromLat, float $fromLng, float $toLat, float $toLng): float
    {
        $h = sin(deg2rad($toLat - $fromLat) / 2) ** 2
            + cos(deg2rad($fromLat)) * cos(deg2rad($toLat)) * sin(deg2rad($toLng - $fromLng) / 2) ** 2;

        return 2 * 6371 * asin(sqrt($h));
    }

    /**
     * The municipalities with these slugs (active or not: a choice saved
     * before a merge still has its name), for the fields that show them.
     *
     * @param  list<string>  $slugs
     * @return list<array{istat_code: string|null, slug: string, name: string, province_code: string, label: string}>
     */
    public static function bySlugs(array $slugs): array
    {
        $slugs = array_slice(array_values(array_unique(array_filter($slugs))), 0, self::MAX_LIMIT);

        return $slugs === [] ? [] : self::format(City::query()
            ->whereIn('slug', $slugs)
            ->orderBy('name')
            ->get(['istat_code', 'slug', 'name', 'province_code']));
    }

    /**
     * @param  iterable<City>  $cities
     * @return list<array{istat_code: string|null, slug: string, name: string, province_code: string, label: string}>
     */
    private static function format(iterable $cities): array
    {
        $rows = [];

        foreach ($cities as $city) {
            $rows[] = [
                'istat_code' => $city->istat_code,
                'slug' => $city->slug,
                'name' => $city->name,
                'province_code' => $city->province_code,
                'label' => $city->label,
            ];
        }

        return $rows;
    }
}
