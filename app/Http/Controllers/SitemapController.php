<?php

namespace App\Http\Controllers;

use App\Models\City;
use App\Models\Discipline;
use App\Models\GroupSession;
use App\Models\GymCourse;
use App\Models\GymProfile;
use App\Models\TrainerProfile;
use App\Support\Areas;
use App\Support\Features;
use Carbon\CarbonInterface;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Cache;

/**
 * /sitemap.xml: the pages search engines should know, the same ones the pages
 * mark as indexed (see the `seo` prop of TrainerSearchController and
 * TrainerProfileController). No page without trainers: the municipalities,
 * provinces and regions (and their "discipline in…" pages) with at least one
 * trainer based there, and the published profiles.
 *
 * Computed again at most once an hour.
 */
class SitemapController extends Controller
{
    public const CACHE_KEY = 'sitemap.xml';

    private const CACHE_SECONDS = 3600;

    public function __invoke(): Response
    {
        $xml = Cache::remember(self::CACHE_KEY, self::CACHE_SECONDS, fn () => view('sitemap', [
            'urls' => $this->urls(),
        ])->render());

        return response($xml, 200, ['Content-Type' => 'application/xml; charset=UTF-8']);
    }

    /**
     * @return list<array{loc: string, lastmod: CarbonInterface|null}>
     */
    private function urls(): array
    {
        $profiles = TrainerProfile::query()
            ->published()
            ->with(['otherCities:id', 'disciplines:id,slug'])
            ->orderBy('id')
            ->get(['id', 'slug', 'city_id', 'updated_at']);

        // Gyms, courses and events switched off (config/features.php): none of their pages.
        $gymUrls = Features::gyms() ? $this->gymUrls() : [];
        $urls = [['loc' => route('home'), 'lastmod' => null]];

        // The pages on MioPersonal itself: what it is, how to reach us, how to join.
        foreach (['how-it-works', 'contact.show', 'trainer.register', ...(Features::gyms() ? ['gym.register'] : [])] as $page) {
            $urls[] = ['loc' => route($page), 'lastmod' => null];
        }

        // "Novità" of all of Italy, once there is someone: the city pages are often empty, not listed.
        if ($profiles->isNotEmpty() || $gymUrls !== []) {
            $urls[] = ['loc' => route('news'), 'lastmod' => null];
        }

        $urls = [
            ...$urls,
            ...$gymUrls,
            ...(Features::courses() ? $this->courseUrls() : []),
            ...(Features::events() ? $this->eventUrls() : []),
        ];

        if ($profiles->isEmpty()) {
            return $urls;
        }

        // Only the municipalities where a trainer is based, not the ~7,900 of Italy.
        $cityIds = $profiles->flatMap(fn (TrainerProfile $profile) => array_filter([$profile->city_id, ...$profile->otherCities->pluck('id')->all()]))->unique();
        $activeCities = City::query()->active()->whereIn('id', $cityIds->all())->get(['id', 'slug', 'province_code', 'region'])->keyBy('id');
        $activeDisciplines = Discipline::query()->active()->pluck('slug', 'id');

        // Every discipline, and every municipality, province and region with its disciplines, that has a trainer.
        // The paths after /personal-trainer/: "roma", "provincia/roma", "regione/lazio".
        $disciplines = [];
        $places = [];
        foreach ($profiles as $profile) {
            $slugs = $profile->disciplines->pluck('slug', 'id')->intersectByKeys($activeDisciplines)->values()->all();
            $disciplines = [...$disciplines, ...$slugs];

            foreach (array_filter([$profile->city_id, ...$profile->otherCities->pluck('id')->all()]) as $cityId) {
                $city = $activeCities->get($cityId);

                if ($city === null) {
                    continue;
                }

                $province = Areas::provinceByCode($city->province_code);
                $paths = array_filter([
                    $city->slug,
                    $province === null ? null : Areas::PROVINCE.'/'.$province['slug'],
                    Areas::REGION.'/'.City::slugFor($city->region),
                ]);

                foreach ($paths as $path) {
                    $places[$path] = [...$places[$path] ?? [], ...$slugs];
                }
            }
        }

        $urls[] = ['loc' => route('trainers.search'), 'lastmod' => null];
        foreach (array_unique($disciplines) as $discipline) {
            $urls[] = ['loc' => route('trainers.search', ['disciplina' => $discipline]), 'lastmod' => null];
        }

        ksort($places);
        foreach ($places as $path => $placeDisciplines) {
            $urls[] = ['loc' => TrainerSearchController::placeUrl($path), 'lastmod' => null];
            foreach (array_unique($placeDisciplines) as $discipline) {
                $urls[] = ['loc' => TrainerSearchController::placeUrl($path, ['disciplina' => $discipline]), 'lastmod' => null];
            }
        }

        foreach ($profiles as $profile) {
            $urls[] = ['loc' => route('trainers.show', $profile->slug), 'lastmod' => $profile->updated_at];
        }

        return $urls;
    }

    /**
     * "Eventi" (Italy and every city with an event) and the events to come.
     *
     * @return list<array{loc: string, lastmod: CarbonInterface|null}>
     */
    private function eventUrls(): array
    {
        $events = GroupSession::query()
            ->listed()
            ->upcoming()
            ->with('city:id,slug,is_active')
            ->orderBy('starts_at')
            ->limit(1000)
            ->get(['id', 'slug', 'city_id', 'updated_at']);

        if ($events->isEmpty()) {
            return [];
        }

        $urls = [['loc' => route('events.search'), 'lastmod' => null]];

        foreach ($events->filter(fn (GroupSession $event) => $event->city !== null && $event->city->is_active)->pluck('city.slug')->unique()->sort() as $city) {
            $urls[] = ['loc' => route('events.search', $city), 'lastmod' => null];
        }

        foreach ($events as $event) {
            $urls[] = ['loc' => route('events.show', $event->slug), 'lastmod' => $event->updated_at];
        }

        return $urls;
    }

    /**
     * The courses' search: Italy and every city with a course (a course has
     * no page of its own, it is on its gym's page).
     *
     * @return list<array{loc: string, lastmod: CarbonInterface|null}>
     */
    private function courseUrls(): array
    {
        $cities = GymCourse::query()
            ->where('is_active', true)
            ->whereHas('lessons')
            ->whereHas('gymProfile', fn ($gym) => $gym->published()->whereHas('city', fn ($city) => $city->active()))
            ->with('gymProfile.city:id,slug')
            ->get()
            ->map(fn (GymCourse $course) => $course->gymProfile->city->slug)
            ->unique()
            ->sort();

        if ($cities->isEmpty()) {
            return [];
        }

        $urls = [['loc' => route('courses.search'), 'lastmod' => null]];

        foreach ($cities as $city) {
            $urls[] = ['loc' => route('courses.search', $city), 'lastmod' => null];
        }

        return $urls;
    }

    /**
     * The gyms' search (Italy and every city with a gym) and the published gyms.
     *
     * @return list<array{loc: string, lastmod: CarbonInterface|null}>
     */
    private function gymUrls(): array
    {
        $gyms = GymProfile::query()
            ->published()
            ->whereHas('city', fn ($city) => $city->active())
            ->with('city:id,slug')
            ->orderBy('id')
            ->get(['id', 'slug', 'city_id', 'updated_at']);

        if ($gyms->isEmpty()) {
            return [];
        }

        $urls = [['loc' => route('gyms.search'), 'lastmod' => null]];

        foreach ($gyms->pluck('city.slug')->unique()->sort() as $city) {
            $urls[] = ['loc' => route('gyms.search', $city), 'lastmod' => null];
        }

        foreach ($gyms as $gym) {
            $urls[] = ['loc' => route('gyms.show', $gym->slug), 'lastmod' => $gym->updated_at];
        }

        return $urls;
    }
}
