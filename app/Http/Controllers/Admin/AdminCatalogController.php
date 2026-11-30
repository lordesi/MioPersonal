<?php

namespace App\Http\Controllers\Admin;

use App\Enums\TrainerProfileStatus;
use App\Http\Controllers\Admin\Concerns\BuildsAdminArea;
use App\Http\Controllers\Controller;
use App\Models\City;
use App\Models\Discipline;
use App\Models\GymProfile;
use App\Support\Areas;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;

/**
 * "Discipline e città": the catalog used by search and trainer profiles.
 * Changes are saved by AdminDisciplineController and AdminCityController.
 */
class AdminCatalogController extends Controller
{
    use BuildsAdminArea;

    public function __invoke(): Response
    {
        // Not the ~7,900 municipalities: the provincial capitals, the ones the team added by
        // hand and the ones where a trainer or a gym is. The others come from the ISTAT import.
        $cities = City::query()
            ->where(fn ($used) => $used
                ->where('is_province_capital', true)
                ->orWhereNull('istat_code')
                ->orWhereIn('id', DB::table('trainer_profiles')->whereNotNull('city_id')->select('city_id'))
                ->orWhereIn('id', DB::table('trainer_profile_city')->select('city_id'))
                ->orWhereIn('id', DB::table('gym_profiles')->select('city_id')))
            ->orderBy('region')->orderBy('name')->get();
        // "N palestre": the approved gyms of each city, with the owner active.
        $gymCounts = GymProfile::query()->approved()
            ->selectRaw('city_id, count(*) as total')
            ->groupBy('city_id')
            ->pluck('total', 'city_id');

        return Inertia::render('admin/catalog', [
            'adminArea' => $this->adminArea(),
            // Hidden ones too: the team must be able to show them again.
            'disciplines' => Discipline::query()
                // "N trainer": the approved profiles that use it.
                ->withCount(['trainerProfiles' => fn ($query) => $query->where('status', TrainerProfileStatus::Approved)])
                ->ordered()->get()
                ->map(fn (Discipline $discipline) => [
                    'id' => $discipline->id,
                    'name' => $discipline->name,
                    'slug' => $discipline->slug,
                    'category' => $discipline->category,
                    'isActive' => $discipline->is_active,
                    'trainerCount' => $discipline->trainer_profiles_count,
                ])->values(),
            // The groups a discipline can be in.
            'categories' => Discipline::CATEGORIES,
            // Region => its cities, regions and cities in alphabetical order.
            'citiesByRegion' => $cities->groupBy('region')->map(fn ($regionCities) => $regionCities->map(fn (City $city) => [
                'id' => $city->id,
                'name' => $city->name,
                'slug' => $city->slug,
                'provinceCode' => $city->province_code,
                'region' => $city->region,
                // "45.4642, 9.19": the same text the form asks for.
                // Only the capitals have them (ISTAT doesn't give the coordinates).
                'coordinates' => $city->lat === null || $city->lng === null ? '' : $city->lat.', '.$city->lng,
                'isActive' => $city->is_active,
                'gymCount' => (int) ($gymCounts[$city->id] ?? 0),
            ])->values()),
            'regions' => array_column(Areas::regions(), 'name'),
        ]);
    }
}
