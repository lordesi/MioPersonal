<?php

namespace App\Http\Controllers;

use App\Models\City;
use App\Models\TrainerProfile;
use App\Support\CatalogOptions;
use App\Support\Features;
use App\Support\NewsFeed;
use App\Support\Seo;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

/**
 * "Novità": the trainers and gyms that joined MioPersonal in the last
 * NewsFeed::DAYS days, in Italy (/novita) or in a city (/novita/milano).
 */
class NewsController extends Controller
{
    /** The page shows at most this many of each. */
    private const LIMIT = 24;

    public function __invoke(Request $request, ?City $city = null): Response
    {
        // A city the team switched off is like a missing one.
        abort_if($city !== null && ! $city->is_active, 404);

        $place = $city === null ? 'in Italia' : "a {$city->name}";
        // Gyms and events switched off (config/features.php): only the trainers.
        $gyms = Features::gyms();

        return Inertia::render('public/news', [
            'city' => $city === null ? null : ['slug' => $city->slug, 'name' => $city->name],
            'trainers' => NewsFeed::trainers($city, self::LIMIT, $request->user()),
            'gyms' => $gyms ? NewsFeed::gyms($city, self::LIMIT, $request->user()) : [],
            'events' => Features::events() ? NewsFeed::events($city, self::LIMIT) : [],
            // The municipalities where a trainer is based (not the ~7,900 of Italy), and the current one.
            'cities' => CatalogOptions::cityOptions([
                $city?->slug,
                ...City::query()->active()->whereIn('id', TrainerProfile::query()->published()->whereNotNull('city_id')->select('city_id'))->pluck('slug')->all(),
            ]),
            'days' => NewsFeed::DAYS,
            'seo' => $gyms
                ? Seo::page(
                    "Nuovi personal trainer e palestre {$place}",
                    "Le novità di MioPersonal {$place}: i personal trainer e le palestre arrivati negli ultimi ".NewsFeed::DAYS.' giorni, verificati dal nostro team.',
                    canonical: route('news', $city?->slug),
                )
                : Seo::page(
                    "Nuovi personal trainer {$place}",
                    "Le novità di MioPersonal {$place}: i personal trainer arrivati negli ultimi ".NewsFeed::DAYS.' giorni, verificati dal nostro team.',
                    canonical: route('news', $city?->slug),
                ),
        ]);
    }
}
