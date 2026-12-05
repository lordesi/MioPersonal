<?php

namespace App\Http\Controllers;

use App\Enums\PlaceType;
use App\Enums\TrainingMode;
use App\Enums\UserRole;
use App\Http\Requests\ClientPreferencesRequest;
use App\Models\City;
use App\Models\ClientPreference;
use App\Models\TrainerProfile;
use App\Support\Areas;
use App\Support\CatalogOptions;
use App\Support\Seo;
use App\Support\Stats;
use App\Support\TrainerAreas;
use App\Support\TrainerCard;
use App\Support\TrainerSlots;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;

/**
 * "Personal trainer a {città}": /personal-trainer/roma, or /personal-trainer
 * for the whole of Italy. Only approved profiles shown in the search; online-only
 * trainers show up in every city. One query on `trainer_profiles` and its
 * computed fields (see docs/database/analisi.md §4.1).
 *
 * Disciplines and goals can be more than one (?disciplina=crossfit,calisthenics):
 * the trainer must have all of them. When nobody matches, the page also gets
 * some similar profiles (see suggestions()).
 *
 * For a client, "Più pertinenti" follows the answers of "Modifica profilo"
 * (see preferenceOrder()): they change the order only, never filter.
 *
 * "Nome" (?nome=marco bianchi): every word must be in the trainer's name.
 *
 * "Scegli data" (?data=2026-11-17) and "Fascia oraria" (?fascia=sera): a free
 * slot that day, starting in that part of the day (see availableIds()).
 *
 * @phpstan-type Place array{kind: string, path: string, name: string, phrase: string, cities: int|Builder<City>, city: City|null, province: array{code: string, name: string, slug: string, region: string, regionSlug: string}|null}
 * @phpstan-type Filters array{nome: string|null, disciplina: list<string>, obiettivo: list<string>, modalita: list<string>, disponibilita: string|null, data: string|null, fascia: string|null, prezzo: string|null, valutazione: string|null, preferiti: string|null, ordina: string|null}
 */
class TrainerSearchController extends Controller
{
    private const PER_PAGE = 12;

    /** "Disponibilità": the first free slot must be at most this many days from today. */
    private const AVAILABILITY_DAYS = ['oggi' => 0, '3-giorni' => 2, 'settimana' => 6];

    /** "Scegli data": at most this many days from today. */
    private const DATE_MAX_DAYS = 60;

    /** "Fascia oraria" without a date: the next this many days, today included. */
    private const TIME_BAND_DAYS = 7;

    /** "Fascia oraria": the start of the slot, [from, to) hours in Rome. */
    private const TIME_BANDS = ['mattina' => [6, 12], 'pomeriggio' => [12, 18], 'sera' => [18, 24]];

    /**
     * "Prezzo a seduta": [min, max] in cents, both included, null = no maximum.
     * The ranges don't overlap: 35 € is "Fino a 35 €", 50 € is "35–50 €".
     */
    private const PRICE_RANGES = [
        'fino-35' => [0, 3500],
        '35-50' => [3501, 5000],
        '50-75' => [5001, 7500],
        '75-100' => [7501, 10000],
        'oltre-100' => [10001, null],
    ];

    /**
     * "★ 3+ / 4+ / 4,5+": the minimum average in tenths of a star. PostgreSQL
     * compares the integer columns with integers only (4.5 would be an error).
     */
    private const RATING_MIN_TENTHS = ['3' => 30, '4' => 40, '4-5' => 45];

    /** The filters left out by the second step of suggestions(). */
    private const MINOR_FILTERS = ['nome', 'disponibilita', 'data', 'fascia', 'prezzo', 'valutazione', 'preferiti'];

    /**
     * "Modalità" (`?modalita=palestra,online`): where the trainer works, any
     * of the ones chosen. "In palestra o studio" is a gym of MioPersonal or a
     * studio of their own.
     */
    private const MODES = [
        'palestra' => [PlaceType::Gym, PlaceType::Studio],
        'aperto' => [PlaceType::Park],
        'online' => [PlaceType::Online],
        'domicilio' => [PlaceType::Home],
    ];

    /** "Nome": as long as `users.first_name`, longer text is cut. */
    private const NAME_MAX_LENGTH = 100;

    /**
     * /personal-trainer (Italy) and /personal-trainer/{municipality}. A
     * municipality without a trainer of its own goes (301) to its province, or
     * region, or Italy: no empty pages for the ~7,900 municipalities.
     */
    public function __invoke(Request $request, ?City $city = null): Response|RedirectResponse
    {
        // A city the team switched off (or merged by ISTAT) is like a missing one.
        abort_if($city !== null && ! $city->is_active, 404);

        // The search box of the 404 page: "pilates roma" becomes /personal-trainer/roma?disciplina=pilates.
        if ($request->filled('q')) {
            return redirect($this->freeTextUrl($request->string('q')->value(), array_column(CatalogOptions::disciplines(), 'value')));
        }

        if ($city === null) {
            return $this->show($request, null);
        }

        if (! Areas::hasLocalTrainers($city->id)) {
            return $this->moveUp($request, $city->province_code, $city->region);
        }

        return $this->show($request, [
            'kind' => 'city',
            'path' => $city->slug,
            'name' => $city->name,
            'phrase' => "a {$city->name}",
            'cities' => $city->id,
            'city' => $city,
            'province' => Areas::provinceByCode($city->province_code),
        ]);
    }

    /** /personal-trainer/provincia/{slug}: the municipalities of the province. */
    public function province(Request $request, string $province): Response|RedirectResponse
    {
        $found = Areas::province($province);
        abort_if($found === null, 404);

        $cities = Areas::cityIds(Areas::PROVINCE, $found['code']);

        if (! Areas::hasLocalTrainers($cities)) {
            return $this->moveUp($request, null, $found['region']);
        }

        return $this->show($request, [
            'kind' => Areas::PROVINCE,
            'path' => Areas::PROVINCE.'/'.$found['slug'],
            'name' => Areas::provinceLabel($found['name']),
            'phrase' => "in provincia di {$found['name']}",
            'cities' => $cities,
            'city' => null,
            'province' => $found,
        ]);
    }

    /** /personal-trainer/regione/{slug}: the municipalities of the region. */
    public function region(Request $request, string $region): Response|RedirectResponse
    {
        $found = Areas::region($region);
        abort_if($found === null, 404);

        $cities = Areas::cityIds(Areas::REGION, $found['name']);

        if (! Areas::hasLocalTrainers($cities)) {
            return $this->moveUp($request, null, null);
        }

        return $this->show($request, [
            'kind' => Areas::REGION,
            'path' => Areas::REGION.'/'.$found['slug'],
            'name' => $found['name'],
            'phrase' => "in {$found['name']}",
            'cities' => $cities,
            'city' => null,
            'province' => null,
        ]);
    }

    /**
     * A place without trainers of its own: 301 to the province (if it has
     * some), else to the region, else to all of Italy. The filters stay.
     */
    private function moveUp(Request $request, ?string $provinceCode, ?string $region): RedirectResponse
    {
        $query = Arr::except($request->query(), ['pagina']);
        $province = $provinceCode === null ? null : Areas::provinceByCode($provinceCode);

        $path = match (true) {
            $province !== null && Areas::hasLocalTrainers(Areas::cityIds(Areas::PROVINCE, $province['code'])) => Areas::PROVINCE.'/'.$province['slug'],
            $region !== null && Areas::hasLocalTrainers(Areas::cityIds(Areas::REGION, $region)) => Areas::REGION.'/'.City::slugFor($region),
            default => null,
        };

        return redirect(self::placeUrl($path, $query), 301);
    }

    /**
     * /personal-trainer, /personal-trainer/roma, /personal-trainer/provincia/milano…
     *
     * @param  array<string, mixed>  $query
     */
    public static function placeUrl(?string $path, array $query = []): string
    {
        $url = route('trainers.search').($path === null ? '' : '/'.$path);

        return $url.($query === [] ? '' : '?'.str_replace('%2C', ',', http_build_query($query)));
    }

    /**
     * The page of a place (null = all of Italy).
     *
     * @param  Place|null  $place
     */
    private function show(Request $request, ?array $place): Response
    {
        $city = $place['city'] ?? null;
        $disciplines = CatalogOptions::disciplines();

        // The "Quando" filter and "Primo slot libero" read the saved first free slot.
        TrainerSlots::refreshStale();

        $filters = $this->filters($request, array_column($disciplines, 'value'));

        // The client's saved trainers: for the full hearts and the "Preferiti" filter.
        $favoriteIds = TrainerCard::favoriteIds($request->user());

        // The client's preferences, for the order (guests and the other roles have none).
        $user = $request->user();
        $preference = $user?->role === UserRole::Client ? $user->clientPreference : null;

        $query = TrainerProfile::query()->published()->with(TrainerCard::RELATIONS);
        $this->filter($query, $filters, $place, $favoriteIds);
        $this->sort($query, $filters['ordina'], $place, $this->onlineOnly($filters), $preference);

        $page = $query->paginate(self::PER_PAGE, ['*'], 'pagina');

        // A page after the last one (old link): show the last one.
        if ($page->currentPage() > $page->lastPage()) {
            $page = $query->paginate(self::PER_PAGE, ['*'], 'pagina', $page->lastPage());
        }

        // The demand, for the team: the next pages are the same search.
        if ($page->currentPage() === 1) {
            Stats::recordSearch(
                $request,
                $city,
                $filters['disciplina'],
                $filters['obiettivo'],
                array_keys(array_filter(Arr::except($filters, ['disciplina', 'obiettivo']), fn ($value) => $value !== null && $value !== [])),
                $page->total(),
            );
        }

        $seo = $this->seo($filters, $place, $page, $disciplines);

        return Inertia::render('public/search', [
            // The place in the URL (a municipality, a province or a region); null = all of Italy.
            'city' => $place === null ? null : ['slug' => $place['path'], 'name' => $city === null ? $place['name'] : $city->label, 'phrase' => $place['phrase']],
            // Merged: "Carica altri trainer" (phones) adds the next page below.
            'trainers' => Inertia::merge($this->cards($page->getCollection(), $favoriteIds)),
            'total' => $page->total(),
            'pagination' => ['currentPage' => $page->currentPage(), 'lastPage' => $page->lastPage()],
            'filters' => $filters,
            'suggestions' => $page->total() === 0 ? $this->suggestions($filters, $place, $favoriteIds, $preference) : null,
            'disciplines' => $disciplines,
            'goals' => CatalogOptions::goals(),
            // With the center of each city, for "Usa la mia posizione".
            'cities' => CatalogOptions::citiesWithCoordinates(),
            // "Dove" also offers the provinces and the regions.
            'areas' => self::areaOptions(),
            'seo' => $seo,
        ]);
    }

    /**
     * The provinces and the regions for "Dove", after the municipalities:
     * value = the path after /personal-trainer/.
     *
     * @return list<array{value: string, label: string}>
     */
    public static function areaOptions(): array
    {
        $options = [];

        foreach (Areas::provinces() as $province) {
            $options[] = ['value' => Areas::PROVINCE.'/'.$province['slug'], 'label' => Areas::provinceLabel($province['name'])];
        }

        foreach (Areas::regions() as $region) {
            $options[] = ['value' => Areas::REGION.'/'.$region['slug'], 'label' => $region['name'].' (regione)'];
        }

        return $options;
    }

    /**
     * The one discipline of the page, if any.
     *
     * @param  Filters  $filters
     * @param  list<array{value: string, label: string}>  $disciplines
     * @return array{value: string, label: string}|null
     */
    private function discipline(array $filters, array $disciplines): ?array
    {
        return count($filters['disciplina']) === 1
            ? collect($disciplines)->firstWhere('value', $filters['disciplina'][0])
            : null;
    }

    /**
     * "online" or "domicilio" when it is the only mode chosen: the two modes
     * with pages of their own (TrainerAreas); null otherwise.
     *
     * @param  Filters  $filters
     */
    private function indexedMode(array $filters): ?string
    {
        $mode = count($filters['modalita']) === 1 ? $filters['modalita'][0] : null;

        return in_array($mode, [TrainerAreas::ONLINE, TrainerAreas::HOME], true) ? $mode : null;
    }

    /**
     * Indexed: Italy or a place (municipality, province, region), with at
     * most one discipline and no other filter, when there are trainers; and
     * the two modes people look for: "Personal trainer online" (with at most
     * one discipline, for all of Italy only: the online trainers are the same
     * from every place) and "Personal trainer a domicilio" (Italy or a place
     * where a trainer of its own trains at home, no discipline). Every other
     * combination (and the empty pages) is `noindex`: endless variants of the
     * same list, or thin pages. The later pages of a list are indexed with
     * their own canonical. Same pages as TrainerAreas::searchUrls().
     *
     * @param  Filters  $filters
     * @param  Place|null  $place
     * @param  LengthAwarePaginator<int, TrainerProfile>  $page
     * @param  list<array{value: string, label: string}>  $disciplines
     * @return array<string, mixed>
     */
    private function seo(array $filters, ?array $place, LengthAwarePaginator $page, array $disciplines): array
    {
        $discipline = $this->discipline($filters, $disciplines);
        $mode = $this->indexedMode($filters);
        $otherFilters = array_filter(Arr::except($filters, $mode === null ? ['disciplina'] : ['disciplina', 'modalita']), fn ($value) => $value !== null && $value !== []);
        $total = $page->total();
        $indexable = $total > 0 && $otherFilters === [] && count($filters['disciplina']) <= 1 && match ($mode) {
            TrainerAreas::ONLINE => $place === null,
            TrainerAreas::HOME => $discipline === null && ($place === null || Areas::hasLocalTrainers($place['cities'], null, PlaceType::Home)),
            // The online-only trainers show up everywhere: a place page needs a trainer of its own.
            default => $place === null || Areas::hasLocalTrainers($place['cities'], $discipline['value'] ?? null),
        };

        $where = $place['phrase'] ?? 'in Italia';
        // "online", "a domicilio a Milano", "a Milano".
        $how = match ($mode) {
            TrainerAreas::ONLINE => 'online',
            TrainerAreas::HOME => $place === null ? 'a domicilio' : "a domicilio {$where}",
            default => $where,
        };
        $title = $discipline === null
            ? "Personal trainer {$how}"
            : "{$discipline['label']} {$how}: personal trainer";

        $count = $total === 1 ? '1 personal trainer verificato' : "{$total} personal trainer verificati";
        $verb = $total === 1 ? 'allena' : 'allenano';
        $topic = $discipline === null ? '' : ' di '.$discipline['label'];
        $compare = 'Confronta profili, prezzi e recensioni di clienti reali e prenota la prima seduta su MioPersonal.';
        $description = match (true) {
            $total === 0 => "Cerca personal trainer{$topic} {$how} su MioPersonal: profili verificati, prezzi chiari e recensioni di clienti reali.",
            $mode === TrainerAreas::ONLINE => "{$count}{$topic} che {$verb} online, da qualsiasi città. {$compare}",
            $mode === TrainerAreas::HOME => "{$count}{$topic} che {$verb} a domicilio {$where}. {$compare}",
            default => "{$count}{$topic} {$where}. {$compare}",
        };
        // The later pages: a description of their own.
        if ($page->currentPage() > 1) {
            $description = "Pagina {$page->currentPage()} di {$page->lastPage()}. {$description}";
        }

        $listUrl = self::placeUrl($place['path'] ?? null);
        $canonical = self::placeUrl($mode === TrainerAreas::ONLINE ? null : ($place['path'] ?? null), array_filter([
            'disciplina' => $discipline['value'] ?? null,
            'modalita' => $mode,
            'pagina' => $page->currentPage() > 1 ? $page->currentPage() : null,
        ]));

        // Home › Personal trainer › region › province › municipality: a place with trainers
        // of its own means its province and region have some too, so their pages exist.
        $crumbs = ['Home' => route('home'), 'Personal trainer' => route('trainers.search')];
        if ($mode === TrainerAreas::ONLINE) {
            $crumbs['Personal trainer online'] = self::placeUrl(null, ['modalita' => TrainerAreas::ONLINE]);
            if ($discipline !== null) {
                $crumbs["{$discipline['label']} online"] = self::placeUrl(null, ['disciplina' => $discipline['value'], 'modalita' => TrainerAreas::ONLINE]);
            }
        } else {
            $province = $place['province'] ?? null;
            if ($province !== null) {
                $crumbs["Personal trainer in {$province['region']}"] = self::placeUrl(Areas::REGION.'/'.$province['regionSlug']);
            }
            if ($province !== null && $place !== null && $place['kind'] === 'city') {
                $crumbs["Personal trainer in provincia di {$province['name']}"] = self::placeUrl(Areas::PROVINCE.'/'.$province['slug']);
            }
            if ($place !== null) {
                $crumbs["Personal trainer {$place['phrase']}"] = $listUrl;
            }
            if ($discipline !== null) {
                $crumbs["{$discipline['label']} {$where}"] = $listUrl.'?disciplina='.$discipline['value'];
            }
            if ($mode === TrainerAreas::HOME) {
                $crumbs["Personal trainer {$how}"] = self::placeUrl($place['path'] ?? null, ['modalita' => TrainerAreas::HOME]);
            }
        }

        $jsonLd = [Seo::breadcrumbs($crumbs)];
        if ($indexable) {
            $jsonLd[] = [
                '@type' => 'ItemList',
                'itemListElement' => array_values($page->getCollection()->map(fn (TrainerProfile $profile, int $index) => [
                    '@type' => 'ListItem',
                    'position' => ($page->currentPage() - 1) * $page->perPage() + $index + 1,
                    'url' => route('trainers.show', $profile->slug),
                    'name' => $profile->user->name,
                ])->all()),
            ];
        }

        return Seo::page(
            title: $page->currentPage() > 1 ? "{$title} (pagina {$page->currentPage()})" : $title,
            description: $description,
            index: $indexable,
            canonical: $canonical,
            jsonLd: $jsonLd,
        );
    }

    /**
     * Free text like "pilates roma": the disciplines and the city it names
     * become filters, the other words a search by name. Longer names first,
     * so "pesi e bodybuilding" is one discipline.
     *
     * @param  list<string>  $disciplineSlugs
     */
    private function freeTextUrl(string $text, array $disciplineSlugs): string
    {
        // "-pilates-roma-": every name is found between two dashes, never inside a word.
        $rest = '-'.Str::slug($text).'-';
        $byLength = fn (string $a, string $b) => strlen($b) <=> strlen($a);

        $found = [];
        usort($disciplineSlugs, $byLength);
        foreach ($disciplineSlugs as $slug) {
            if (str_contains($rest, "-{$slug}-")) {
                $found[] = $slug;
                $rest = str_replace("-{$slug}-", '-', $rest);
            }
        }

        $citySlugs = City::query()->where('is_active', true)->pluck('slug')->all();
        usort($citySlugs, $byLength);
        $city = Arr::first($citySlugs, fn (string $slug) => str_contains($rest, "-{$slug}-"));
        if ($city !== null) {
            $rest = str_replace("-{$city}-", '-', $rest);
        }

        $name = trim(str_replace('-', ' ', $rest));

        return route('trainers.search', array_filter([
            'city' => $city,
            'disciplina' => implode(',', $found),
            'nome' => $name,
        ], fn (?string $value) => $value !== null && $value !== ''));
    }

    /**
     * The filters in the URL. Unknown values are ignored instead of showing an error.
     *
     * @param  list<string>  $disciplineSlugs
     * @return Filters
     */
    private function filters(Request $request, array $disciplineSlugs): array
    {
        $allowed = [
            'disponibilita' => array_keys(self::AVAILABILITY_DAYS),
            'fascia' => array_keys(self::TIME_BANDS),
            'prezzo' => array_keys(self::PRICE_RANGES),
            // PHP turns the keys '3' and '4' into numbers: back to text, like the URL.
            'valutazione' => array_map('strval', array_keys(self::RATING_MIN_TENTHS)),
            'preferiti' => ['1'],
            'ordina' => ['slot', 'prezzo', 'valutazione'],
        ];

        // Free text: the spaces at the ends and the double ones go away.
        $name = $request->string('nome')->squish()->limit(self::NAME_MAX_LENGTH, '')->value();

        $filters = [
            'nome' => $name === '' ? null : $name,
            'disciplina' => $this->listFilter($request, 'disciplina', $disciplineSlugs),
            'obiettivo' => $this->listFilter($request, 'obiettivo', CatalogOptions::goalSlugs()),
            'modalita' => $this->modes($request),
            'data' => $this->dateFilter($request->string('data')->value()),
        ];

        foreach ($allowed as $name => $values) {
            $value = $request->string($name)->value();
            $filters[$name] = in_array($value, $values, true) ? $value : null;
        }

        // A day chosen in the calendar replaces "Oggi / Questa settimana".
        if ($filters['data'] !== null) {
            $filters['disponibilita'] = null;
        }

        /** @var Filters $filters */
        return $filters;
    }

    /** "Scegli data": a real day, from today (in Rome) to DATE_MAX_DAYS later; anything else is ignored. */
    private function dateFilter(string $value): ?string
    {
        if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $value) !== 1) {
            return null;
        }

        $date = CarbonImmutable::createFromFormat('!Y-m-d', $value, TrainerSlots::TIMEZONE);
        $today = CarbonImmutable::now(TrainerSlots::TIMEZONE)->startOfDay();

        if ($date === null || $date->format('Y-m-d') !== $value || $date->lessThan($today) || $date->greaterThan($today->addDays(self::DATE_MAX_DAYS))) {
            return null;
        }

        return $value;
    }

    /**
     * A filter with more values, separated by commas: "crossfit,calisthenics".
     * Only the allowed ones, once each, in the order of the URL.
     *
     * @param  list<string>  $allowed
     * @return list<string>
     */
    private function listFilter(Request $request, string $name, array $allowed): array
    {
        $value = $request->query($name);
        $values = is_string($value) ? explode(',', $value) : [];

        return array_values(array_unique(array_intersect($values, $allowed)));
    }

    /**
     * The modes of "Modalità", in their order. The links from before the four
     * modes still work: "presenza" was every place but online, `domicilio=1`
     * the filter "A domicilio".
     *
     * @return list<string>
     */
    private function modes(Request $request): array
    {
        $value = $request->query('modalita');
        $values = is_string($value) ? explode(',', $value) : [];

        if (in_array('presenza', $values, true)) {
            array_push($values, 'palestra', 'aperto', 'domicilio');
        }

        if ($request->query('domicilio') === '1') {
            $values[] = 'domicilio';
        }

        return array_values(array_intersect(array_keys(self::MODES), $values));
    }

    /**
     * Only "Online" chosen: the city doesn't count.
     *
     * @param  Filters  $filters
     */
    private function onlineOnly(array $filters): bool
    {
        return $filters['modalita'] === ['online'];
    }

    /**
     * @param  Builder<TrainerProfile>  $query
     * @param  Filters  $filters
     * @param  list<int>  $favoriteIds
     * @param  bool  $matchAll  false = at least one of the disciplines and one of the goals (suggestions)
     * @param  Place|null  $place
     */
    private function filter(Builder $query, array $filters, ?array $place, array $favoriteIds, bool $matchAll = true): void
    {
        $disciplines = $filters['disciplina'];
        $goals = $filters['obiettivo'];

        if ($filters['nome'] !== null) {
            // Each word on its own, anywhere in "first last": "bianchi marco" finds Marco Bianchi.
            // Lowercase on both sides; a % or _ typed by the client is a plain character.
            $words = explode(' ', mb_strtolower($filters['nome']));

            $query->whereHas('user', function (Builder $user) use ($words) {
                foreach ($words as $word) {
                    $user->whereRaw("lower(first_name || ' ' || last_name) like ? escape '\\'", ['%'.addcslashes($word, '%_\\').'%']);
                }
            });
        }

        if ($disciplines !== []) {
            // All of them: among the chosen disciplines the trainer has as many as were chosen.
            $query->whereHas(
                'disciplines',
                fn (Builder $discipline) => $discipline->whereIn('slug', $disciplines),
                '>=',
                $matchAll ? count($disciplines) : 1,
            );
        }

        if ($goals !== []) {
            // One goal at a time (the tests' SQLite can't look for a whole list at once).
            $query->where(function (Builder $chosen) use ($goals, $matchAll) {
                foreach ($goals as $goal) {
                    $chosen->whereJsonContains('goals', $goal, $matchAll ? 'and' : 'or');
                }
            });
        }

        // Online sessions work from anywhere: the place only counts in person.
        if ($place !== null && ! $this->onlineOnly($filters)) {
            // basedIn(): main city, other cities, or a gym there.
            $query->where(fn (Builder $inCity) => $inCity
                ->where(fn (Builder $based) => $based->basedIn($place['cities']))
                ->orWhere(fn (Builder $onlineOnly) => $onlineOnly->where('trains_online', true)->where('trains_in_person', false)));
        }

        if ($filters['modalita'] !== []) {
            $types = array_merge(...array_map(fn (string $mode) => self::MODES[$mode], $filters['modalita']));
            $query->whereHas('places', fn (Builder $chosen) => $chosen->whereIn('type', array_map(fn (PlaceType $type) => $type->value, $types)));
        }

        if ($filters['disponibilita'] !== null) {
            $lastDay = now(TrainerSlots::TIMEZONE)->startOfDay()->addDays(self::AVAILABILITY_DAYS[$filters['disponibilita']])->endOfDay();
            $query->whereNotNull('next_free_slot_at')->where('next_free_slot_at', '<=', $lastDay->utc());
        }

        if ($filters['prezzo'] !== null) {
            [$min, $max] = self::PRICE_RANGES[$filters['prezzo']];
            $query->where('price_from_cents', '>=', $min)
                ->when($max !== null, fn (Builder $price) => $price->where('price_from_cents', '<=', $max));
        }

        if ($filters['valutazione'] !== null) {
            // The average is rating_sum / rating_count: compared without dividing, in tenths.
            $query->where('rating_count', '>', 0)->whereRaw('rating_sum * 10 >= ? * rating_count', [self::RATING_MIN_TENTHS[$filters['valutazione']]]);
        }

        // "Preferiti": only the saved trainers. Guests have none, so no results.
        if ($filters['preferiti'] !== null) {
            $query->whereIn('trainer_profiles.id', $favoriteIds);
        }

        // Last: it reads the slots of the trainers left by the other filters.
        if ($filters['data'] !== null || $filters['fascia'] !== null) {
            $query->whereIn('trainer_profiles.id', $this->availableIds($query, $filters['data'], $filters['fascia']));
        }
    }

    /**
     * The trainers of the query with a free slot on the day (or in the next
     * TIME_BAND_DAYS days) starting in the time band (or at any time). The
     * saved first free slot leaves out at once who has nothing before the
     * end of those days; the slots of the others are computed like on the
     * profile (TrainerSlots::days()).
     *
     * @param  Builder<TrainerProfile>  $query
     * @return list<int>
     */
    private function availableIds(Builder $query, ?string $date, ?string $band): array
    {
        $today = CarbonImmutable::now(TrainerSlots::TIMEZONE)->startOfDay();
        $first = $date === null ? $today : CarbonImmutable::parse($date, TrainerSlots::TIMEZONE)->startOfDay();
        $last = $date === null ? $today->addDays(self::TIME_BAND_DAYS - 1) : $first;
        $days = (int) $today->diffInDays($last) + 1;
        [$from, $to] = $band === null ? [0, 24] : self::TIME_BANDS[$band];

        $candidates = (clone $query)
            ->setEagerLoads([])
            ->whereNotNull('next_free_slot_at')
            ->where('next_free_slot_at', '<=', $last->endOfDay()->utc())
            ->get();

        $ids = [];

        // All the candidates' slots in a few queries, not five per trainer.
        foreach (TrainerSlots::daysForMany($candidates, $days) as $id => $profileDays) {
            foreach ($profileDays as $day) {
                if ($day['date'] < $first->toDateString()) {
                    continue;
                }

                foreach ($day['slots'] as $slot) {
                    $hour = CarbonImmutable::parse($slot['start'])->setTimezone(TrainerSlots::TIMEZONE)->hour;

                    if ($hour >= $from && $hour < $to) {
                        $ids[] = $id;

                        continue 3;
                    }
                }
            }
        }

        return $ids;
    }

    /**
     * No trainer matches every filter: up to 12 similar profiles, from the
     * closest. Each step leaves out more and the first one that finds
     * somebody wins; the city and the mode always stay.
     *  - some: at least one of the chosen disciplines and goals;
     *  - fewer-filters: like "some", without name, availability, price, rating, home and favorites;
     *  - city: every trainer of the city (or of Italy).
     * The trainers with more of the chosen disciplines and goals come first.
     *
     * @param  Filters  $filters
     * @param  list<int>  $favoriteIds
     * @param  Place|null  $place
     * @return array{step: string, trainers: list<array<string, mixed>>}|null
     */
    private function suggestions(array $filters, ?array $place, array $favoriteIds, ?ClientPreference $preference): ?array
    {
        $fewer = $filters;

        foreach (self::MINOR_FILTERS as $name) {
            $fewer[$name] = null;
        }

        $steps = [
            'some' => count($filters['disciplina']) > 1 || count($filters['obiettivo']) > 1 ? $filters : null,
            'fewer-filters' => $fewer !== $filters ? $fewer : null,
            'city' => $filters['disciplina'] !== [] || $filters['obiettivo'] !== [] ? [...$fewer, 'disciplina' => [], 'obiettivo' => []] : null,
        ];

        foreach (array_filter($steps) as $step => $relaxed) {
            $query = TrainerProfile::query()->published();
            $this->filter($query, $relaxed, $place, $favoriteIds, matchAll: false);
            $this->sort($query, $relaxed['ordina'], $place, $this->onlineOnly($relaxed), $preference);

            $ids = $this->closestIds($query, $relaxed);

            if ($ids !== []) {
                // Loaded with everything the cards need, back in the order of $ids.
                $trainers = TrainerProfile::query()->with(TrainerCard::RELATIONS)->findMany($ids)
                    ->sortBy(fn (TrainerProfile $profile) => array_search($profile->id, $ids, true));

                return ['step' => $step, 'trainers' => $this->cards($trainers, $favoriteIds)];
            }
        }

        return null;
    }

    /**
     * The first 12 trainers of the query, those with more of the chosen
     * disciplines and goals first; with the same number, the query's order.
     * Counted here in PHP: only the id, the goals and the count are read.
     *
     * @param  Builder<TrainerProfile>  $query
     * @param  Filters  $filters
     * @return list<int>
     */
    private function closestIds(Builder $query, array $filters): array
    {
        $query->select(['trainer_profiles.id', 'trainer_profiles.goals'])
            ->withCount(['disciplines as matching_disciplines' => fn (Builder $discipline) => $discipline->whereIn('slug', $filters['disciplina'])]);

        // A discipline counts more than a goal (there are 5 goals at most).
        $points = fn (TrainerProfile $profile) => (int) $profile->getAttribute('matching_disciplines') * 10
            + count(array_intersect($profile->goals ?? [], $filters['obiettivo']));

        // PHP keeps the order of the trainers with the same points.
        return array_values($query->get()->sortByDesc($points)->take(self::PER_PAGE)->pluck('id')->all());
    }

    /**
     * The trainer cards, with the full heart for the trainers the client saved.
     *
     * @param  iterable<TrainerProfile>  $profiles
     * @param  list<int>  $favoriteIds
     * @return list<array<string, mixed>>
     */
    private function cards(iterable $profiles, array $favoriteIds): array
    {
        $cards = [];

        foreach ($profiles as $profile) {
            $cards[] = [...TrainerCard::from($profile), 'favorite' => in_array($profile->id, $favoriteIds, true)];
        }

        return $cards;
    }

    /**
     * "Più pertinenti" (no sort): first the client's preferences (see
     * preferenceOrder()), then in a city its own trainers before the
     * online-only ones, then the most reviewed. A sort chosen in the page
     * wins over the preferences.
     *
     * @param  Builder<TrainerProfile>  $query
     * @param  Place|null  $place
     */
    private function sort(Builder $query, ?string $sort, ?array $place, bool $onlineOnly, ?ClientPreference $preference): void
    {
        if ($sort === null && $preference !== null) {
            $this->preferenceOrder($query, $preference, $place, $onlineOnly);
        }

        match ($sort) {
            'slot' => $query->orderByRaw('next_free_slot_at is null')->orderBy('next_free_slot_at'),
            'prezzo' => $query->orderBy('price_from_cents'),
            'valutazione' => $query->orderByRaw('case when rating_count = 0 then 0 else rating_sum * 1.0 / rating_count end desc'),
            default => $place !== null && ! $onlineOnly
                ? $query->orderByRaw('case when trains_in_person then 0 else 1 end')->orderByDesc('rating_count')
                : $query->orderByDesc('rating_count'),
        };

        $query->orderBy('id');
    }

    /**
     * The answers of "Modifica profilo", one after the other: the next one
     * only counts between trainers equal in the ones before.
     *  1. the preferred city (based there or going there), only for the whole
     *     of Italy and not for online sessions, where the city doesn't count;
     *  2. the preferred mode (in person or online);
     *  3. more of the preferred disciplines;
     *  4. the preferred goal;
     *  5. a price within the budget.
     * The preferred times are left out: they would need every trainer's slots.
     *
     * @param  Builder<TrainerProfile>  $query
     * @param  Place|null  $place
     */
    private function preferenceOrder(Builder $query, ClientPreference $preference, ?array $place, bool $onlineOnly): void
    {
        if ($place === null && ! $onlineOnly && $preference->city_id !== null && $preference->mode !== TrainingMode::Online) {
            $query->orderByRaw(
                'case when trainer_profiles.city_id = ? or exists (select 1 from trainer_profile_city where trainer_profile_city.trainer_profile_id = trainer_profiles.id and trainer_profile_city.city_id = ?) then 0 else 1 end',
                [$preference->city_id, $preference->city_id],
            );
        }

        match ($preference->mode) {
            TrainingMode::InPerson => $query->orderByRaw('case when trains_in_person then 0 else 1 end'),
            TrainingMode::Online => $query->orderByRaw('case when trains_online then 0 else 1 end'),
            default => null,
        };

        $disciplineIds = $preference->discipline_ids ?? [];

        if ($disciplineIds !== []) {
            $query->orderByDesc(DB::table('trainer_profile_discipline')
                ->selectRaw('count(*)')
                ->whereColumn('trainer_profile_discipline.trainer_profile_id', 'trainer_profiles.id')
                ->whereIn('trainer_profile_discipline.discipline_id', $disciplineIds));
        }

        if ($preference->goal !== null) {
            // Same check as the "Obiettivo" filter, on a copy of the row (it also works in the tests' SQLite).
            $query->orderByDesc(DB::table('trainer_profiles as same')
                ->selectRaw('count(*)')
                ->whereColumn('same.id', 'trainer_profiles.id')
                ->whereJsonContains('same.goals', $preference->goal));
        }

        // The end of the slider is "Nessun limite".
        $budget = $preference->budget_max_cents;

        if ($budget !== null && $budget < ClientPreferencesRequest::BUDGET_MAX_CENTS) {
            $query->orderByRaw('case when price_from_cents <= ? then 0 else 1 end', [$budget]);
        }
    }
}
