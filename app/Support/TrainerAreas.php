<?php

namespace App\Support;

use App\Enums\PlaceType;
use App\Http\Controllers\TrainerSearchController;
use App\Models\City;
use App\Models\Discipline;
use App\Models\TrainerProfile;
use Illuminate\Support\Facades\Cache;

/**
 * Where the published trainers are, counted once for the whole site: every
 * municipality, province and region with a trainer based there (main city or
 * other cities), with its disciplines and how many train at home or online.
 *
 * The pages of the search that are worth indexing come from here, so they
 * agree everywhere: the sitemap, the links "Cerca altri personal trainer" on
 * the profiles, the cities of the footer. Only real numbers: nothing written
 * by hand about a place.
 *
 * @phpstan-type Area array{path: string|null, kind: string, name: string, phrase: string, province: string|null, region: string|null, trainers: int, home: int, online: int, priceFrom: int|null, disciplines: array<string, int>}
 * @phpstan-type Index array{italy: Area, onlineDisciplines: array<string, int>, places: array<string, Area>, disciplines: array<string, string>}
 * @phpstan-type ExploreLink array{label: string, href: string}
 * @phpstan-type ExploreGroup array{title: string, links: list<ExploreLink>}
 */
final class TrainerAreas
{
    public const CACHE_KEY = 'trainer-areas';

    private const CACHE_SECONDS = 900;

    /** The modes with pages of their own (?modalita=…). */
    public const ONLINE = 'online';

    public const HOME = 'domicilio';

    /** @return Index */
    public static function all(): array
    {
        return Cache::remember(self::CACHE_KEY, self::CACHE_SECONDS, fn () => self::compute());
    }

    public static function forget(): void
    {
        Cache::forget(self::CACHE_KEY);
    }

    /**
     * The URLs of the search worth indexing, as TrainerSearchController marks
     * them: Italy, every place with a trainer of its own, their disciplines,
     * "online" (Italy only) and "a domicilio" where someone trains at home.
     *
     * @return list<string>
     */
    public static function searchUrls(): array
    {
        $index = self::all();

        if ($index['italy']['trainers'] === 0) {
            return [];
        }

        $urls = [TrainerSearchController::placeUrl(null)];
        foreach (array_keys($index['italy']['disciplines']) as $discipline) {
            $urls[] = TrainerSearchController::placeUrl(null, ['disciplina' => $discipline]);
        }
        if ($index['italy']['online'] > 0) {
            $urls[] = TrainerSearchController::placeUrl(null, ['modalita' => self::ONLINE]);
            foreach (array_keys($index['onlineDisciplines']) as $discipline) {
                $urls[] = TrainerSearchController::placeUrl(null, ['disciplina' => $discipline, 'modalita' => self::ONLINE]);
            }
        }
        if ($index['italy']['home'] > 0) {
            $urls[] = TrainerSearchController::placeUrl(null, ['modalita' => self::HOME]);
        }

        foreach ($index['places'] as $path => $place) {
            $urls[] = TrainerSearchController::placeUrl($path);
            foreach (array_keys($place['disciplines']) as $discipline) {
                $urls[] = TrainerSearchController::placeUrl($path, ['disciplina' => $discipline]);
            }
            if ($place['home'] > 0) {
                $urls[] = TrainerSearchController::placeUrl($path, ['modalita' => self::HOME]);
            }
        }

        return $urls;
    }

    /**
     * "Esplora" on a published profile: the indexed searches the trainer is
     * part of (the city, its disciplines there, at home, online).
     *
     * @return list<ExploreGroup>
     */
    public static function profileExplore(TrainerProfile $profile): array
    {
        $index = self::all();
        $names = $index['disciplines'];
        $slugs = array_values($profile->disciplines->map(fn (Discipline $discipline) => $discipline->slug)->filter(fn (string $slug) => isset($names[$slug]))->all());
        $types = $profile->places->pluck('type');
        $groups = [];

        $cities = array_values(array_filter([$profile->city?->slug, ...$profile->otherCities->pluck('slug')->all()]));
        $main = $cities === [] ? null : ($index['places'][$cities[0]] ?? null);

        $links = [];
        foreach ($cities as $slug) {
            $place = $index['places'][$slug] ?? null;
            if ($place !== null) {
                $links[] = self::link("Personal trainer {$place['phrase']}", $slug);
            }
        }
        if ($main !== null && $main['province'] !== null && isset($index['places'][$main['province']])) {
            $province = $index['places'][$main['province']];
            $links[] = self::link("Personal trainer {$province['phrase']}", $province['path']);
        }
        if ($main !== null && $types->contains(PlaceType::Home) && $main['home'] > 0) {
            $links[] = self::link(self::homeTitle($main), $main['path'], ['modalita' => self::HOME]);
        }
        if ($types->contains(PlaceType::Online) && $index['italy']['online'] > 0) {
            $links[] = self::link('Personal trainer online', null, ['modalita' => self::ONLINE]);
        }
        if ($links !== []) {
            $groups[] = ['title' => 'Zone e modalità', 'links' => $links];
        }

        $links = [];
        foreach ($slugs as $slug) {
            if ($main !== null && isset($main['disciplines'][$slug])) {
                $links[] = self::link("{$names[$slug]} {$main['phrase']}", $main['path'], ['disciplina' => $slug]);
            } elseif ($types->contains(PlaceType::Online) && isset($index['onlineDisciplines'][$slug])) {
                $links[] = self::link("{$names[$slug]} online", null, ['disciplina' => $slug, 'modalita' => self::ONLINE]);
            } elseif (isset($index['italy']['disciplines'][$slug])) {
                $links[] = self::link("{$names[$slug]} in Italia", null, ['disciplina' => $slug]);
            }
        }
        if ($links !== []) {
            $groups[] = ['title' => 'Discipline', 'links' => $links];
        }

        return $groups;
    }

    /**
     * The municipalities with more trainers, for the footer.
     *
     * @return list<ExploreLink>
     */
    public static function topCities(int $limit): array
    {
        $cities = array_filter(self::all()['places'], fn (array $place) => $place['kind'] === 'city');
        uasort($cities, fn (array $a, array $b) => [$b['trainers'], $a['name']] <=> [$a['trainers'], $b['name']]);

        return array_values(array_map(
            fn (array $place) => self::link("Personal trainer {$place['phrase']}", $place['path']),
            array_slice($cities, 0, $limit),
        ));
    }

    /**
     * "Personal trainer a domicilio a Milano"; for Italy without "in Italia".
     *
     * @param  Area  $area
     */
    private static function homeTitle(array $area): string
    {
        return 'Personal trainer a domicilio'.($area['path'] === null ? '' : " {$area['phrase']}");
    }

    /**
     * @param  array<string, string>  $query
     * @return ExploreLink
     */
    private static function link(string $label, ?string $path, array $query = []): array
    {
        return ['label' => $label, 'href' => TrainerSearchController::placeUrl($path, $query)];
    }

    /** @return Index */
    private static function compute(): array
    {
        $names = Discipline::query()->active()->ordered()->pluck('name', 'slug')->all();

        $profiles = TrainerProfile::query()
            ->published()
            ->with(['otherCities:id', 'disciplines:id,slug', 'places:id,trainer_profile_id,type'])
            ->orderBy('id')
            ->get(['id', 'city_id', 'price_from_cents']);

        $cityIds = $profiles->flatMap(fn (TrainerProfile $profile) => array_filter([$profile->city_id, ...$profile->otherCities->pluck('id')->all()]))->unique();
        $cities = City::query()->active()->whereIn('id', $cityIds->all())->get(['id', 'slug', 'name', 'province_code', 'region'])->keyBy('id');

        $italy = self::area(null, 'italy', 'Italia', 'in Italia', null, null);
        $online = [];
        $places = [];

        foreach ($profiles as $profile) {
            $slugs = array_values($profile->disciplines->map(fn (Discipline $discipline) => $discipline->slug)->filter(fn (string $slug) => isset($names[$slug]))->all());
            $types = $profile->places->pluck('type');
            $home = $types->contains(PlaceType::Home);
            $trainsOnline = $types->contains(PlaceType::Online);

            self::count($italy, $slugs, $home, $trainsOnline, $profile->price_from_cents);
            if ($trainsOnline) {
                foreach ($slugs as $slug) {
                    $online[$slug] = ($online[$slug] ?? 0) + 1;
                }
            }

            // Every place once per trainer, even with two municipalities of the same province.
            $paths = [];
            foreach (array_unique(array_filter([$profile->city_id, ...$profile->otherCities->pluck('id')->all()])) as $cityId) {
                $city = $cities->get($cityId);

                if ($city === null) {
                    continue;
                }

                $province = Areas::provinceByCode($city->province_code);
                $regionPath = Areas::REGION.'/'.City::slugFor($city->region);
                $provincePath = $province === null ? null : Areas::PROVINCE.'/'.$province['slug'];

                $places[$city->slug] ??= self::area($city->slug, 'city', $city->name, "a {$city->name}", $provincePath, $regionPath);
                $paths[$city->slug] = true;

                if ($province !== null && $provincePath !== null) {
                    $places[$provincePath] ??= self::area($provincePath, Areas::PROVINCE, Areas::provinceLabel($province['name']), "in provincia di {$province['name']}", null, $regionPath);
                    $paths[$provincePath] = true;
                }

                $places[$regionPath] ??= self::area($regionPath, Areas::REGION, $city->region, "in {$city->region}", null, null);
                $paths[$regionPath] = true;
            }

            foreach (array_keys($paths) as $path) {
                self::count($places[$path], $slugs, $home, $trainsOnline, $profile->price_from_cents);
            }
        }

        ksort($places);
        $italy['disciplines'] = self::byCount($italy['disciplines'], $names);
        foreach ($places as $path => $place) {
            $places[$path]['disciplines'] = self::byCount($place['disciplines'], $names);
        }

        return [
            'italy' => $italy,
            'onlineDisciplines' => self::byCount($online, $names),
            'places' => $places,
            'disciplines' => $names,
        ];
    }

    /** @return Area */
    private static function area(?string $path, string $kind, string $name, string $phrase, ?string $province, ?string $region): array
    {
        return [
            'path' => $path,
            'kind' => $kind,
            'name' => $name,
            'phrase' => $phrase,
            'province' => $province,
            'region' => $region,
            'trainers' => 0,
            'home' => 0,
            'online' => 0,
            'priceFrom' => null,
            'disciplines' => [],
        ];
    }

    /**
     * @param  Area  $area
     * @param  list<string>  $slugs
     */
    private static function count(array &$area, array $slugs, bool $home, bool $online, ?int $priceFrom): void
    {
        $area['trainers']++;
        $area['home'] += (int) $home;
        $area['online'] += (int) $online;
        if ($priceFrom !== null && $priceFrom > 0) {
            $area['priceFrom'] = $area['priceFrom'] === null ? $priceFrom : min($area['priceFrom'], $priceFrom);
        }
        foreach ($slugs as $slug) {
            $area['disciplines'][$slug] = ($area['disciplines'][$slug] ?? 0) + 1;
        }
    }

    /**
     * More trainers first, then the order of the catalog.
     *
     * @param  array<string, int>  $counts
     * @param  array<string, string>  $names
     * @return array<string, int>
     */
    private static function byCount(array $counts, array $names): array
    {
        $order = array_flip(array_keys($names));
        uksort($counts, fn (string $a, string $b) => [$counts[$b], $order[$a]] <=> [$counts[$a], $order[$b]]);

        return $counts;
    }
}
