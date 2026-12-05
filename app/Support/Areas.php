<?php

namespace App\Support;

use App\Enums\PlaceType;
use App\Models\City;
use App\Models\TrainerProfile;
use Illuminate\Database\Eloquent\Builder;

/**
 * Where to look for a trainer, from the smallest place: a municipality
 * (/personal-trainer/{city}), a province (/personal-trainer/provincia/{slug})
 * or a region (/personal-trainer/regione/{slug}). Provinces and regions come
 * from the columns of `cities` (the ISTAT list): no table of their own.
 */
final class Areas
{
    public const PROVINCE = 'provincia';

    public const REGION = 'regione';

    /**
     * Every province of the active municipalities, by name.
     *
     * @return list<array{code: string, name: string, slug: string, region: string, regionSlug: string}>
     */
    public static function provinces(): array
    {
        return CatalogOptions::remember('provinces', fn () => array_values(City::query()
            ->active()
            ->selectRaw('province_code, max(province_name) as province_name, max(region) as region')
            ->groupBy('province_code')
            ->get()
            ->map(function (City $city) {
                // Cities added by the team before the ISTAT list may miss the province name.
                $name = (string) ($city->province_name ?? $city->province_code);

                return [
                    'code' => $city->province_code,
                    'name' => $name,
                    'slug' => City::slugFor($name),
                    'region' => $city->region,
                    'regionSlug' => City::slugFor($city->region),
                ];
            })
            ->sortBy('name', SORT_NATURAL | SORT_FLAG_CASE)
            ->values()
            ->all()));
    }

    /**
     * @return list<array{name: string, slug: string}>
     */
    public static function regions(): array
    {
        return array_values(collect(self::provinces())
            ->map(fn (array $province) => ['name' => $province['region'], 'slug' => $province['regionSlug']])
            ->unique('slug')
            ->sortBy('name', SORT_NATURAL | SORT_FLAG_CASE)
            ->values()
            ->all());
    }

    /**
     * @return array{code: string, name: string, slug: string, region: string, regionSlug: string}|null
     */
    public static function province(string $slug): ?array
    {
        return collect(self::provinces())->firstWhere('slug', $slug);
    }

    /**
     * @return array{code: string, name: string, slug: string, region: string, regionSlug: string}|null
     */
    public static function provinceByCode(string $code): ?array
    {
        return collect(self::provinces())->firstWhere('code', $code);
    }

    /**
     * @return array{name: string, slug: string}|null
     */
    public static function region(string $slug): ?array
    {
        return collect(self::regions())->firstWhere('slug', $slug);
    }

    /**
     * The ids of the municipalities of a province or a region, for whereIn().
     *
     * @return Builder<City>
     */
    public static function cityIds(string $kind, string $value): Builder
    {
        return City::query()->select('id')->where($kind === self::PROVINCE ? 'province_code' : 'region', $value);
    }

    /**
     * A published trainer works in person there: the page has something to
     * show and goes in the sitemap. The online-only trainers show up
     * everywhere, so they don't count.
     *
     * @param  int|Builder<City>  $cities  a municipality, or the ids of a province or a region
     * @param  PlaceType|null  $placeType  only who trains there (e.g. PlaceType::Home: "a domicilio")
     */
    public static function hasLocalTrainers(int|Builder $cities, ?string $disciplineSlug = null, ?PlaceType $placeType = null): bool
    {
        return TrainerProfile::query()
            ->published()
            ->basedIn($cities)
            ->when($disciplineSlug !== null, fn (Builder $query) => $query->whereHas('disciplines', fn (Builder $discipline) => $discipline->where('slug', $disciplineSlug)))
            ->when($placeType !== null, fn (Builder $query) => $query->whereHas('places', fn (Builder $place) => $place->where('type', $placeType)))
            ->exists();
    }

    /** "Provincia di Monza e della Brianza", for the menus of the search. */
    public static function provinceLabel(string $name): string
    {
        return 'Provincia di '.$name;
    }
}
