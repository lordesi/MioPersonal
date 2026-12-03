<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Discipline;
use App\Support\CatalogOptions;
use App\Support\MunicipalitySearch;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * The catalog for whoever needs it outside the pages (the pages get the same
 * lists from CatalogOptions as props, so they work with SSR):
 *  - GET /api/disciplines: the active ones, grouped by category;
 *  - GET /api/goals: the active training goals;
 *  - GET /api/municipalities?q=berg&limit=10: the autocomplete of the city
 *    fields, "Nome (SIGLA)" because some municipalities share a name;
 *    ?slugs=bergamo,castro-le gives the names of chosen ones;
 *  - GET /api/municipalities/nearest?lat=45.53&lng=9.37: the municipality
 *    closest to the user's position ("Usa la mia posizione").
 * Public, read only, limited per IP (RateLimiter "catalog-api").
 */
class CatalogController extends Controller
{
    /** The lists change rarely: browsers and Cloudflare can keep them a while. */
    private const MAX_AGE_SECONDS = 3600;

    public function disciplines(): JsonResponse
    {
        $groups = [];

        foreach (CatalogOptions::disciplines() as $position => $discipline) {
            $groups[$discipline['category']][] = [
                'slug' => $discipline['value'],
                'name' => $discipline['label'],
                'sort_order' => $position + 1,
            ];
        }

        $data = [];
        foreach ([...Discipline::CATEGORIES, Discipline::OTHER_CATEGORY] as $category) {
            if (isset($groups[$category])) {
                $data[] = ['category' => $category, 'disciplines' => $groups[$category]];
            }
        }

        return $this->cached(['data' => $data]);
    }

    public function goals(): JsonResponse
    {
        $data = [];

        foreach (CatalogOptions::goals() as $position => $goal) {
            $data[] = ['slug' => $goal['value'], 'name' => $goal['label'], 'sort_order' => $position + 1];
        }

        return $this->cached(['data' => $data]);
    }

    public function municipalities(Request $request): JsonResponse
    {
        $request->validate([
            'q' => ['nullable', 'string', 'max:100'],
            'limit' => ['nullable', 'integer', 'between:1,'.MunicipalitySearch::MAX_LIMIT],
            'slugs' => ['nullable', 'string', 'max:2000'],
        ]);

        $data = $request->filled('slugs')
            ? MunicipalitySearch::bySlugs(explode(',', $request->string('slugs')->value()))
            : MunicipalitySearch::search($request->string('q')->value(), $request->integer('limit', MunicipalitySearch::DEFAULT_LIMIT));

        return $this->cached(['data' => $data]);
    }

    /**
     * "Usa la mia posizione": the municipality closest to the point, or null.
     * The browser sends the position rounded to ~1 km; it is not saved.
     */
    public function nearestMunicipality(Request $request): JsonResponse
    {
        $data = $request->validate([
            'lat' => ['required', 'numeric', 'between:-90,90'],
            'lng' => ['required', 'numeric', 'between:-180,180'],
        ]);

        return response()
            ->json(['data' => MunicipalitySearch::nearest((float) $data['lat'], (float) $data['lng'])])
            ->header('Cache-Control', 'private, max-age='.self::MAX_AGE_SECONDS);
    }

    /**
     * @param  array<string, mixed>  $body
     */
    private function cached(array $body): JsonResponse
    {
        return response()->json($body)->header('Cache-Control', 'public, max-age='.self::MAX_AGE_SECONDS);
    }
}
