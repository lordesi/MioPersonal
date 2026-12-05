<?php

namespace App\Http\Controllers;

use App\Models\GroupSession;
use App\Models\GymCourse;
use App\Models\GymProfile;
use App\Models\TrainerProfile;
use App\Support\Features;
use App\Support\TrainerAreas;
use Carbon\CarbonInterface;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Cache;

/**
 * /sitemap.xml: the pages search engines should know, the same ones the pages
 * mark as indexed (see the `seo` prop of TrainerSearchController and
 * TrainerProfileController). No page without trainers: the municipalities,
 * provinces and regions (and their "discipline in…" and "a domicilio" pages)
 * with at least one trainer based there (App\Support\TrainerAreas), "online",
 * and the published profiles.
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
            ->orderBy('id')
            ->get(['id', 'slug', 'updated_at']);

        // Gyms, courses and events switched off (config/features.php): none of their pages.
        $gymUrls = Features::gyms() ? $this->gymUrls() : [];
        $urls = [['loc' => route('home'), 'lastmod' => null]];

        // The pages on MioPersonal itself: what it is, how to reach us, how to join.
        foreach (['how-it-works', 'for-trainers', 'contact.show', 'trainer.register', ...(Features::gyms() ? ['gym.register'] : [])] as $page) {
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

        // The searches worth indexing: Italy and every place with a trainer of its own, their
        // disciplines, "online" and "a domicilio" (the same pages TrainerSearchController indexes).
        foreach (TrainerAreas::searchUrls() as $url) {
            $urls[] = ['loc' => $url, 'lastmod' => null];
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
