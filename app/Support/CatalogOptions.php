<?php

namespace App\Support;

use App\Models\City;
use App\Models\Discipline;
use App\Models\Goal;
use App\Models\GymProfile;
use App\Models\TrainerProfile;
use Closure;
use Illuminate\Support\Facades\Cache;

/**
 * The lists of the catalog (tables `disciplines`, `goals`, `cities`), in the
 * format of the menus and chips: { value: slug, label: name }. Every page and
 * the API (/api/disciplines, /api/goals, /api/municipalities) read them from
 * here, so they are the same everywhere.
 *
 * Kept in the cache: any change to a discipline, a goal or a city (the models
 * call flush(), the import too) starts a new version of the cache.
 */
final class CatalogOptions
{
    /** Old versions expire by themselves. */
    private const CACHE_SECONDS = 86400;

    private const VERSION_KEY = 'catalog.version';

    /** The cached lists are computed again on the next request. */
    public static function flush(): void
    {
        Cache::forever(self::VERSION_KEY, self::version() + 1);
    }

    /**
     * A list from the cache of the current version.
     *
     * @template T
     *
     * @param  Closure(): T  $compute
     * @return T
     */
    public static function remember(string $name, Closure $compute): mixed
    {
        return Cache::remember('catalog.'.self::version().'.'.$name, self::CACHE_SECONDS, $compute);
    }

    private static function version(): int
    {
        return (int) Cache::get(self::VERSION_KEY, 1);
    }

    /**
     * Active disciplines, category by category (see Discipline::scopeOrdered()).
     *
     * @return list<array{value: string, label: string, category: string}>
     */
    public static function disciplines(): array
    {
        return self::remember('disciplines', fn () => array_values(Discipline::query()
            ->active()
            ->ordered()
            ->get(['slug', 'name', 'category'])
            ->map(fn (Discipline $discipline) => [
                'value' => $discipline->slug,
                'label' => $discipline->name,
                'category' => $discipline->category ?? Discipline::OTHER_CATEGORY,
            ])
            ->all()));
    }

    /**
     * Active goals, in the team's order.
     *
     * @return list<array{value: string, label: string}>
     */
    public static function goals(): array
    {
        return self::remember('goals', fn () => array_values(Goal::query()
            ->active()
            ->orderBy('sort_order')
            ->orderBy('id')
            ->get(['slug', 'name'])
            ->map(fn (Goal $goal) => ['value' => $goal->slug, 'label' => $goal->name])
            ->all()));
    }

    /**
     * The slugs a client or a trainer can choose.
     *
     * @return list<string>
     */
    public static function goalSlugs(): array
    {
        return array_column(self::goals(), 'value');
    }

    /**
     * The chosen municipalities, for the fields that show them: the page
     * doesn't get the ~7,900 of Italy, the field asks /api/municipalities
     * while the user types.
     *
     * @param  iterable<string|null>  $slugs
     * @return list<array{value: string, label: string}>
     */
    public static function cityOptions(iterable $slugs): array
    {
        $slugs = array_values(array_unique(array_filter([...$slugs], fn (?string $slug) => $slug !== null && $slug !== '')));

        if ($slugs === []) {
            return [];
        }

        return array_values(City::query()
            ->whereIn('slug', $slugs)
            ->orderBy('name')
            ->get(['slug', 'name', 'province_code'])
            ->map(fn (City $city) => ['value' => $city->slug, 'label' => $city->label])
            ->all());
    }

    /**
     * The main city and the other ones of a trainer, with their names.
     *
     * @return list<array{value: string, label: string}>
     */
    public static function profileCities(?TrainerProfile $profile): array
    {
        if ($profile === null) {
            return [];
        }

        $profile->loadMissing(['city', 'otherCities']);

        return self::cityOptions([$profile->city?->slug, ...$profile->otherCities->pluck('slug')->all()]);
    }

    /**
     * The approved gyms, for "In palestra" of the trainer's profile: by city, then name.
     *
     * @return list<array{id: int, name: string, city: string}>
     */
    public static function gyms(): array
    {
        return array_values(GymProfile::query()
            ->approved()
            ->join('cities', 'cities.id', '=', 'gym_profiles.city_id')
            ->orderBy('cities.name')
            ->orderBy('gym_profiles.name')
            ->get(['gym_profiles.id', 'gym_profiles.name', 'cities.name as city_name'])
            ->map(fn (GymProfile $gym) => [
                'id' => $gym->id,
                'name' => $gym->name,
                'city' => (string) $gym->getAttribute('city_name'),
            ])
            ->all());
    }

    /**
     * The provincial capitals with their center: "Usa la mia posizione" falls
     * back on the closest one when /api/municipalities/nearest can't answer.
     *
     * @return list<array{value: string, label: string, region: string, lat: float, lng: float}>
     */
    public static function citiesWithCoordinates(): array
    {
        return self::remember('cities-with-coordinates', fn () => array_values(City::query()
            ->active()
            ->where('is_province_capital', true)
            ->whereNotNull('lat')
            ->whereNotNull('lng')
            ->orderBy('name')
            ->get(['slug', 'name', 'province_code', 'region', 'lat', 'lng'])
            ->map(fn (City $city) => [
                'value' => $city->slug,
                'label' => $city->label,
                'region' => $city->region,
                'lat' => (float) $city->lat,
                'lng' => (float) $city->lng,
            ])
            ->all()));
    }
}
