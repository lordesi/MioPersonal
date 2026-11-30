<?php

namespace Tests\Feature;

use App\Enums\PlaceType;
use App\Enums\TrainingMode;
use App\Http\Middleware\HandleInertiaRequests;
use App\Models\City;
use App\Models\Discipline;
use App\Models\TrainerProfile;
use App\Models\User;
use App\Support\TrainerSlots;
use Carbon\CarbonImmutable;
use Database\Seeders\CatalogSeeder;
use Database\Seeders\DemoTrainerSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class TrainerSearchTest extends TestCase
{
    use RefreshDatabase;

    /**
     * Disciplines and cities come from the catalog, the 9 approved trainers and
     * the 5 waiting for the team from the demo seeder (rolled back after each test).
     */
    protected function setUp(): void
    {
        parent::setUp();

        $this->seed([CatalogSeeder::class, DemoTrainerSeeder::class]);
    }

    public function test_search_page_shows_every_trainer_of_italy_without_a_city()
    {
        $this->get(route('trainers.search'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('public/search')
                ->where('city', null)
                ->has('trainers', 9)
                ->where('total', 9)
                ->where('pagination', ['currentPage' => 1, 'lastPage' => 1])
                ->where('filters.nome', null)
                ->where('filters.disciplina', [])
                ->where('filters.obiettivo', [])
                // Only when nothing matches.
                ->where('suggestions', null)
                ->has('trainers.0', fn (Assert $trainer) => $trainer
                    ->whereType('name', 'string')
                    ->whereType('city', 'string')
                    ->whereType('priceFromCents', 'integer')
                    ->whereType('nextSlotLabel', 'string')
                    ->etc()
                )
                ->has('disciplines', 27)
                ->where('disciplines.0', ['value' => 'functional', 'label' => 'Functional', 'category' => 'Forza'])
                ->has('goals', 12)
                // The provinces and the regions for "Dove".
                ->where('areas', fn ($areas) => collect($areas)->contains(['value' => 'provincia/milano', 'label' => 'Provincia di Milano'])
                    && collect($areas)->contains(['value' => 'regione/lombardia', 'label' => 'Lombardia (regione)']))
                // The capitals with their center, for "Usa la mia posizione".
                ->has('cities', 109)
                ->where('cities.0.value', 'agrigento')
                ->where('cities.0.label', 'Agrigento (AG)')
                ->where('cities.0.region', 'Sicilia')
                ->whereType('cities.0.lat', 'double')
                ->whereType('cities.0.lng', 'double')
            );
    }

    public function test_a_city_shows_its_trainers_and_the_online_only_ones()
    {
        $this->get(route('trainers.search', 'milano'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('city', ['slug' => 'milano', 'name' => 'Milano (MI)', 'phrase' => 'a Milano'])
                // Giulia, Marco, Andrea (Milano), Elena (Monza, also goes to Milano), Sara (online).
                ->where('total', 5)
                // In person first, the most reviewed first.
                ->where('trainers.0.name', 'Marco Bianchi')
                // Sara Colombo trains only online: she shows up in every city, after the local ones.
                ->where('trainers.4.name', 'Sara Colombo')
            );

        $this->get(route('trainers.search', 'roma'))
            ->assertInertia(fn (Assert $page) => $page->where('total', 3));
    }

    public function test_online_sessions_ignore_the_city()
    {
        $this->get(route('trainers.search', ['city' => 'roma', 'modalita' => 'online']))
            ->assertInertia(fn (Assert $page) => $page->where('total', 5));
    }

    public function test_an_unknown_city_is_not_found()
    {
        $this->get(route('trainers.search', 'atlantide'))->assertNotFound();
    }

    public function test_the_discipline_filter_uses_the_catalog_slugs()
    {
        $this->get(route('trainers.search', ['disciplina' => 'pilates']))
            ->assertInertia(fn (Assert $page) => $page
                ->where('filters.disciplina', ['pilates'])
                ->where('total', 3)
                ->where('trainers.0.name', 'Giulia Rossi')
            );

        $this->get(route('trainers.search', ['disciplina' => 'pesi-e-bodybuilding']))
            ->assertInertia(fn (Assert $page) => $page->where('total', 3));
    }

    public function test_more_disciplines_find_the_trainers_who_do_all_of_them()
    {
        // Pilates: Giulia, Sara and Elena. Pilates and Yoga together: only Sara and Elena.
        $this->get(route('trainers.search', ['disciplina' => 'yoga,pilates']))
            ->assertInertia(fn (Assert $page) => $page
                ->where('filters.disciplina', ['yoga', 'pilates'])
                ->where('total', 2)
                ->where('trainers', fn ($trainers) => collect($trainers)->pluck('name')->sort()->values()->all() === ['Elena Ricci', 'Sara Colombo'])
            );
    }

    public function test_the_name_filter_finds_every_word_in_any_order()
    {
        // Marco Ferri is still waiting for the team: only Marco Bianchi.
        foreach (['bianchi', 'MARCO', 'bianchi marco', '  marco   bian '] as $name) {
            $this->get(route('trainers.search', ['nome' => $name]))
                ->assertInertia(fn (Assert $page) => $page
                    ->where('total', 1)
                    ->where('trainers.0.name', 'Marco Bianchi')
                );
        }

        // The spaces at the ends and the double ones go away.
        $this->get(route('trainers.search', ['nome' => '  marco   bian ']))
            ->assertInertia(fn (Assert $page) => $page->where('filters.nome', 'marco bian'));
    }

    public function test_the_name_filter_works_with_the_city_and_the_other_filters()
    {
        // Conti: Andrea in Milano (Laura is waiting for the team).
        $this->get(route('trainers.search', ['city' => 'milano', 'nome' => 'conti']))
            ->assertInertia(fn (Assert $page) => $page
                ->where('total', 1)
                ->where('trainers.0.name', 'Andrea Conti')
            );

        $this->get(route('trainers.search', ['city' => 'roma', 'nome' => 'conti']))
            ->assertInertia(fn (Assert $page) => $page->where('total', 0));
    }

    public function test_an_unknown_name_suggests_the_trainers_without_the_name()
    {
        // Nobody is called Mario: the 3 of Pilates.
        $this->get(route('trainers.search', ['nome' => 'mario', 'disciplina' => 'pilates']))
            ->assertInertia(fn (Assert $page) => $page
                ->where('total', 0)
                ->where('suggestions.step', 'fewer-filters')
                ->has('suggestions.trainers', 3)
            );
    }

    public function test_percent_and_underscore_in_the_name_are_plain_characters()
    {
        foreach (['%', '_', 'm%o'] as $name) {
            $this->get(route('trainers.search', ['nome' => $name]))
                ->assertInertia(fn (Assert $page) => $page->where('total', 0));
        }
    }

    public function test_the_goal_filter_finds_the_trainers_with_all_the_goals()
    {
        // Massa muscolare: Marco, Luca, Andrea and Francesca.
        $this->get(route('trainers.search', ['obiettivo' => 'muscle']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('filters.obiettivo', ['muscle'])
                ->where('total', 4)
            );

        // Massa muscolare and Preparazione atletica: Luca and Francesca. An unknown goal is ignored.
        $this->get(route('trainers.search', ['obiettivo' => 'muscle,athletic,volare']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('filters.obiettivo', ['muscle', 'athletic'])
                ->where('total', 2)
            );
    }

    public function test_nobody_with_both_disciplines_suggests_who_does_one_of_them()
    {
        // In Milano nobody does Crossfit and Calisthenics: Andrea does Calisthenics
        // (Luca does Crossfit, but in Torino).
        $this->get(route('trainers.search', ['city' => 'milano', 'disciplina' => 'crossfit,calisthenics']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('total', 0)
                ->where('suggestions.step', 'some')
                ->has('suggestions.trainers', 1)
                ->where('suggestions.trainers.0.name', 'Andrea Conti')
            );
    }

    public function test_suggestions_put_first_who_has_more_of_the_chosen_goals()
    {
        // Nobody has all three. Luca and Francesca have two of them (Luca has more reviews).
        $this->get(route('trainers.search', ['obiettivo' => 'muscle,posture,athletic']))
            ->assertInertia(fn (Assert $page) => $page
                ->where('total', 0)
                ->where('suggestions.step', 'some')
                ->where('suggestions.trainers.0.name', 'Luca Ferrari')
                ->where('suggestions.trainers.1.name', 'Francesca Marino')
            );
    }

    public function test_suggestions_leave_out_the_minor_filters()
    {
        // Nobody of Pilates costs more than 100 â‚¬: the 3 of Pilates, at any price.
        $this->get(route('trainers.search', ['disciplina' => 'pilates', 'prezzo' => 'oltre-100']))
            ->assertInertia(fn (Assert $page) => $page
                ->where('total', 0)
                ->where('suggestions.step', 'fewer-filters')
                ->has('suggestions.trainers', 3)
            );
    }

    public function test_suggestions_end_with_the_trainers_of_the_city()
    {
        // Nobody does Boxe in Roma: Chiara, Francesca and Sara (online).
        $this->get(route('trainers.search', ['city' => 'roma', 'disciplina' => 'boxe']))
            ->assertInertia(fn (Assert $page) => $page
                ->where('total', 0)
                ->where('suggestions.step', 'city')
                ->has('suggestions.trainers', 3)
            );
    }

    public function test_mode_price_and_home_filters()
    {
        $this->get(route('trainers.search', ['modalita' => 'online']))
            ->assertInertia(fn (Assert $page) => $page->where('total', 5));

        // Sara (30 â‚¬) and Davide (35 â‚¬).
        $this->get(route('trainers.search', ['prezzo' => 'fino-35']))
            ->assertInertia(fn (Assert $page) => $page->where('total', 2));

        // Chiara (38 â‚¬), Elena and Andrea (40 â‚¬), Giulia and Luca (45 â‚¬), Marco (50 â‚¬):
        // Davide's 35 â‚¬ is already "Fino a 35 â‚¬".
        $this->get(route('trainers.search', ['prezzo' => '35-50']))
            ->assertInertia(fn (Assert $page) => $page->where('total', 6));

        // Francesca (55 â‚¬): 50 â‚¬ is already "35â€“50 â‚¬".
        $this->get(route('trainers.search', ['prezzo' => '50-75']))
            ->assertInertia(fn (Assert $page) => $page->where('total', 1));

        // No maximum: nobody of the demo trainers costs more than 100 â‚¬.
        $this->get(route('trainers.search', ['prezzo' => 'oltre-100']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page->where('total', 0));

        $this->get(route('trainers.search', ['domicilio' => '1']))
            ->assertInertia(fn (Assert $page) => $page->where('total', 5));
    }

    public function test_the_mode_filter_takes_any_of_the_places_chosen()
    {
        $count = fn (array $types) => TrainerProfile::query()->published()
            ->whereHas('places', fn ($place) => $place->whereIn('type', array_map(fn (PlaceType $type) => $type->value, $types)))
            ->count();

        foreach ([
            'palestra' => [PlaceType::Gym, PlaceType::Studio],
            'aperto' => [PlaceType::Park],
            'online' => [PlaceType::Online],
            'domicilio' => [PlaceType::Home],
            'aperto,domicilio' => [PlaceType::Park, PlaceType::Home],
        ] as $modes => $types) {
            $this->get(route('trainers.search', ['modalita' => $modes]))
                ->assertInertia(fn (Assert $page) => $page
                    ->where('total', $count($types))
                    ->where('filters.modalita', explode(',', $modes))
                );
        }

        // Unknown modes are ignored; the old "presenza" is every place but online.
        $this->get(route('trainers.search', ['modalita' => 'luna,presenza']))
            ->assertInertia(fn (Assert $page) => $page
                ->where('filters.modalita', ['palestra', 'aperto', 'domicilio'])
                ->where('total', $count([PlaceType::Gym, PlaceType::Studio, PlaceType::Park, PlaceType::Home]))
            );
    }

    /**
     * Wednesday 14 October 2026, 10:00 in Rome. The first free slots are set by
     * hand, so the test doesn't depend on the day it runs.
     */
    private function freezeFirstFreeSlots(): void
    {
        $this->travelTo(CarbonImmutable::parse('2026-10-14 10:00', 'Europe/Rome'));

        TrainerProfile::query()->update(['next_free_slot_at' => null]);

        $slots = [
            'giulia-rossi' => '2026-10-14 18:00', // today
            'chiara-galli' => '2026-10-16 23:30', // last evening of the 3 days (21:30 UTC)
            'andrea-conti' => '2026-10-17 00:30', // just after the 3 days, still in the week
            'elena-ricci' => '2026-10-20 09:00', // last day of the week
            'sara-colombo' => '2026-10-21 09:00', // after the week
        ];

        foreach ($slots as $slug => $time) {
            TrainerProfile::query()->where('slug', $slug)->update([
                'next_free_slot_at' => CarbonImmutable::parse($time, 'Europe/Rome')->utc(),
            ]);
        }
    }

    public function test_the_availability_filter_counts_whole_days_in_rome()
    {
        $this->freezeFirstFreeSlots();

        $this->get(route('trainers.search', ['disponibilita' => 'oggi']))
            ->assertInertia(fn (Assert $page) => $page
                ->where('filters.disponibilita', 'oggi')
                ->where('total', 1)
                ->where('trainers.0.name', 'Giulia Rossi')
            );

        // Giulia and Chiara.
        $this->get(route('trainers.search', ['disponibilita' => '3-giorni']))
            ->assertInertia(fn (Assert $page) => $page->where('total', 2));

        // Giulia, Chiara, Andrea and Elena.
        $this->get(route('trainers.search', ['disponibilita' => 'settimana']))
            ->assertInertia(fn (Assert $page) => $page->where('total', 4));
    }

    /**
     * The names of the published trainers with a free slot on the day (in Rome)
     * starting between the hours [from, to), computed like the profile does.
     *
     * @return list<string>
     */
    private function namesWithSlot(CarbonImmutable $day, int $from = 0, int $to = 24): array
    {
        $days = (int) CarbonImmutable::now('Europe/Rome')->startOfDay()->diffInDays($day) + 1;

        // One trainer at a time with days(): the search computes them all at once (daysForMany()).
        return TrainerProfile::query()->published()->with(['user', 'workingHours'])->get()
            ->filter(fn (TrainerProfile $profile) => collect(TrainerSlots::days($profile, $days)[$days - 1]['slots'])
                ->contains(function (array $slot) use ($from, $to) {
                    $hour = CarbonImmutable::parse($slot['start'])->setTimezone('Europe/Rome')->hour;

                    return $hour >= $from && $hour < $to;
                }))
            ->map(fn (TrainerProfile $profile) => $profile->user->name)
            ->sort()->values()->all();
    }

    /**
     * The demo trainers are made in setUp() with the real clock: after going
     * back in time their saved first free slot can be later than the real
     * one (refreshStale() only redoes the past ones). Redo them all.
     */
    private function refreshFirstSlots(): void
    {
        TrainerProfile::query()->with('workingHours')->each(fn (TrainerProfile $profile) => TrainerSlots::refresh($profile));
    }

    /** @param  array<string, string>  $query */
    private function searchedNames(array $query): array
    {
        $names = [];

        $this->get(route('trainers.search', $query))
            ->assertOk()
            ->assertInertia(function (Assert $page) use (&$names) {
                $names = collect($page->toArray()['props']['trainers'])->pluck('name')->sort()->values()->all();
            });

        return $names;
    }

    public function test_the_date_filter_shows_the_trainers_with_a_free_slot_that_day()
    {
        $this->travelTo(CarbonImmutable::parse('2026-11-16 09:00', 'Europe/Rome'));
        $this->refreshFirstSlots();
        $tomorrow = CarbonImmutable::parse('2026-11-17', 'Europe/Rome');

        $expected = $this->namesWithSlot($tomorrow);
        $this->assertNotEmpty($expected);
        $this->assertSame($expected, $this->searchedNames(['data' => '2026-11-17']));

        $this->get(route('trainers.search', ['data' => '2026-11-17']))
            ->assertInertia(fn (Assert $page) => $page
                ->where('filters.data', '2026-11-17')
                ->where('total', count($expected))
                // A filtered list is not for search engines.
                ->where('seo.index', false)
            );
    }

    public function test_the_time_band_keeps_only_the_slots_starting_in_it()
    {
        $this->travelTo(CarbonImmutable::parse('2026-11-16 09:00', 'Europe/Rome'));
        $this->refreshFirstSlots();
        $tomorrow = CarbonImmutable::parse('2026-11-17', 'Europe/Rome');

        $this->assertSame(
            $this->namesWithSlot($tomorrow, 18, 24),
            $this->searchedNames(['data' => '2026-11-17', 'fascia' => 'sera']),
        );
        $this->assertSame(
            $this->namesWithSlot($tomorrow, 6, 12),
            $this->searchedNames(['data' => '2026-11-17', 'fascia' => 'mattina']),
        );
    }

    public function test_the_time_band_alone_looks_at_the_next_seven_days()
    {
        $this->travelTo(CarbonImmutable::parse('2026-11-16 09:00', 'Europe/Rome'));
        $this->refreshFirstSlots();

        $expected = collect(range(0, 6))
            ->flatMap(fn (int $index) => $this->namesWithSlot(CarbonImmutable::parse('2026-11-16', 'Europe/Rome')->addDays($index), 12, 18))
            ->unique()->sort()->values()->all();

        $this->assertSame($expected, $this->searchedNames(['fascia' => 'pomeriggio']));
    }

    public function test_the_time_band_reads_as_many_queries_with_more_trainers()
    {
        $this->travelTo(CarbonImmutable::parse('2026-11-16 09:00', 'Europe/Rome'));
        $this->refreshFirstSlots();

        $queries = function (): int {
            DB::flushQueryLog();
            DB::enableQueryLog();
            $this->get(route('trainers.search', ['fascia' => 'sera']))->assertOk();
            DB::disableQueryLog();

            return count(DB::getQueryLog());
        };

        // The first request also fills the cache of the catalog (disciplines, goals, provinces).
        $queries();
        $before = $queries();

        // Five more trainers free every evening: five more candidates to compute.
        TrainerProfile::factory()->count(5)->approved()->bookable()->create(['visible_in_search' => true])
            ->each(fn (TrainerProfile $profile) => TrainerSlots::refresh($profile->refresh()->load('workingHours')));

        $names = $this->searchedNames(['fascia' => 'sera']);
        $this->assertCount(5, array_filter($names, fn (string $name) => in_array($name, TrainerProfile::query()->latest('id')->limit(5)->with('user')->get()->pluck('user.name')->all(), true)));
        $this->assertSame($before, $queries());
    }

    public function test_a_trainer_without_a_saved_first_free_slot_is_left_out_at_once()
    {
        $this->travelTo(CarbonImmutable::parse('2026-11-16 09:00', 'Europe/Rome'));
        $this->refreshFirstSlots();

        $expected = $this->namesWithSlot(CarbonImmutable::parse('2026-11-17', 'Europe/Rome'));
        $first = TrainerProfile::query()->published()->whereHas('user', fn ($user) => $user
            ->whereRaw("first_name || ' ' || last_name = ?", [$expected[0]]))->firstOrFail();
        // As if the last refresh had found nothing free.
        $first->forceFill(['next_free_slot_at' => null])->saveQuietly();

        $this->assertNotContains($expected[0], $this->searchedNames(['data' => '2026-11-17']));
    }

    public function test_a_chosen_day_replaces_the_quick_availability()
    {
        $this->travelTo(CarbonImmutable::parse('2026-11-16 09:00', 'Europe/Rome'));

        $this->get(route('trainers.search', ['data' => '2026-11-20', 'disponibilita' => 'oggi']))
            ->assertInertia(fn (Assert $page) => $page
                ->where('filters.data', '2026-11-20')
                ->where('filters.disponibilita', null)
            );
    }

    public function test_wrong_or_far_dates_and_unknown_bands_are_ignored()
    {
        $this->travelTo(CarbonImmutable::parse('2026-11-16 09:00', 'Europe/Rome'));

        foreach (['domani', '2026-02-30', '2026-11-15', '2027-01-16', '17/11/2026'] as $date) {
            $this->get(route('trainers.search', ['data' => $date, 'fascia' => 'notte']))
                ->assertOk()
                ->assertInertia(fn (Assert $page) => $page
                    ->where('filters.data', null)
                    ->where('filters.fascia', null)
                    ->where('total', 9)
                );
        }

        // The last day allowed: 60 days from today.
        $this->get(route('trainers.search', ['data' => '2027-01-15']))
            ->assertInertia(fn (Assert $page) => $page->where('filters.data', '2027-01-15'));
    }

    public function test_suggestions_leave_out_the_date_and_the_band()
    {
        $this->travelTo(CarbonImmutable::parse('2026-11-16 09:00', 'Europe/Rome'));

        // A name nobody has: the suggestions drop it, and the day and the band with it.
        $this->get(route('trainers.search', ['data' => '2026-12-20', 'fascia' => 'mattina', 'nome' => 'zzz']))
            ->assertInertia(fn (Assert $page) => $page
                ->where('total', 0)
                ->where('suggestions.step', 'fewer-filters')
                ->has('suggestions.trainers', 9)
            );
    }

    public function test_the_home_search_bar_combines_city_discipline_availability_and_mode()
    {
        $this->freezeFirstFreeSlots();

        // What the home sends: Cosa = Pilates, Dove = Milano, Quando, In presenza.
        // Giulia (Milano) and Elena (Monza, also Milano); Sara is online only.
        $this->get(route('trainers.search', [
            'city' => 'milano',
            'disciplina' => 'pilates',
            'disponibilita' => 'settimana',
            'modalita' => 'presenza',
        ]))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('city', ['slug' => 'milano', 'name' => 'Milano (MI)', 'phrase' => 'a Milano'])
                ->where('total', 2)
            );

        $this->get(route('trainers.search', [
            'city' => 'milano',
            'disciplina' => 'pilates',
            'disponibilita' => 'oggi',
            'modalita' => 'presenza',
        ]))
            ->assertInertia(fn (Assert $page) => $page
                ->where('total', 1)
                ->where('trainers.0.name', 'Giulia Rossi')
            );
    }

    public function test_sort_by_price_puts_the_cheapest_first()
    {
        $this->get(route('trainers.search', ['ordina' => 'prezzo']))
            ->assertInertia(fn (Assert $page) => $page
                ->where('trainers.0.name', 'Sara Colombo')
                ->where('trainers.0.priceFromCents', 3000)
                ->where('trainers.8.name', 'Francesca Marino')
                ->where('trainers.8.priceFromCents', 5500)
            );
    }

    public function test_the_rating_filter_compares_the_average()
    {
        // 4.5 or more: Giulia, Marco, Sara, Luca, Davide, Chiara, Andrea. Not the new ones.
        $this->get(route('trainers.search', ['valutazione' => '4-5']))
            ->assertInertia(fn (Assert $page) => $page->where('total', 7));

        // Every demo average is 4.6 or more: Andrea goes to exactly 4.0 and Chiara
        // to exactly 3.0, so each level gets one more trainer (the limit counts).
        TrainerProfile::query()->where('slug', 'andrea-conti')->update(['rating_sum' => 4 * 14, 'rating_count' => 14]);
        TrainerProfile::query()->where('slug', 'chiara-galli')->update(['rating_sum' => 3 * 27, 'rating_count' => 27]);

        $this->get(route('trainers.search', ['valutazione' => '4-5']))
            ->assertInertia(fn (Assert $page) => $page->where('total', 5));

        $this->get(route('trainers.search', ['valutazione' => '4']))
            ->assertInertia(fn (Assert $page) => $page
                ->where('filters.valutazione', '4')
                ->where('total', 6)
            );

        $this->get(route('trainers.search', ['valutazione' => '3']))
            ->assertInertia(fn (Assert $page) => $page->where('total', 7));
    }

    public function test_the_favorites_filter_shows_only_the_saved_trainers()
    {
        $client = User::factory()->create();
        $saved = TrainerProfile::query()->published()->orderBy('id')->limit(2)->get();
        $client->favoriteTrainers()->attach($saved->pluck('id'), ['created_at' => now()]);

        $this->actingAs($client)
            ->get(route('trainers.search', ['preferiti' => '1']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('filters.preferiti', '1')
                ->where('total', 2)
                ->where('trainers', fn ($trainers) => collect($trainers)->pluck('slug')->sort()->values()->all() === $saved->pluck('slug')->sort()->values()->all())
                ->where('auth.favoritesCount', 2)
            );
    }

    public function test_guests_have_no_favorites_to_show()
    {
        $this->get(route('trainers.search', ['preferiti' => '1']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page->where('total', 0));
    }

    public function test_no_results_when_nothing_matches()
    {
        $this->get(route('trainers.search', ['disciplina' => 'boxe', 'modalita' => 'online']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->has('trainers', 0)
                ->where('total', 0)
                // Every online trainer of Italy instead.
                ->where('suggestions.step', 'city')
                ->has('suggestions.trainers', 5)
            );
    }

    public function test_unknown_filter_values_are_ignored()
    {
        $this->get(route('trainers.search', ['disciplina' => 'acquagym', 'obiettivo' => 'fitness', 'zona' => 'brera', 'pagina' => 99]))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('filters.disciplina', [])
                // A goal of the old list.
                ->where('filters.obiettivo', [])
                ->missing('filters.zona')
                ->where('total', 9)
                ->where('pagination.currentPage', 1)
            );
    }

    public function test_the_preferred_city_comes_first_without_filtering()
    {
        $names = $this->namesFor(['city_id' => $this->cityId('milano')]);

        // Milano (and Elena, from Monza, who also goes there) first, the most reviewed first;
        // then everybody else: it's an order, not a filter.
        $this->assertSame([
            'Marco Bianchi', 'Giulia Rossi', 'Andrea Conti', 'Elena Ricci',
            'Chiara Galli', 'Luca Ferrari', 'Sara Colombo', 'Davide Greco', 'Francesca Marino',
        ], $names);
    }

    public function test_more_preferred_disciplines_come_first_within_the_city()
    {
        $names = $this->namesFor([
            'city_id' => $this->cityId('milano'),
            'discipline_ids' => Discipline::query()->whereIn('slug', ['yoga', 'pilates'])->pluck('id')->all(),
        ]);

        // Elena does both, Giulia only Pilates; outside Milano Sara does both, Chiara only Yoga.
        $this->assertSame([
            'Elena Ricci', 'Giulia Rossi', 'Marco Bianchi', 'Andrea Conti',
            'Sara Colombo', 'Chiara Galli', 'Luca Ferrari', 'Davide Greco', 'Francesca Marino',
        ], $names);
    }

    public function test_the_preferred_goal_and_budget_come_after_the_city()
    {
        $milano = $this->cityId('milano');

        $byGoal = $this->namesFor(['city_id' => $milano, 'goal' => 'muscle']);
        $this->assertSame(['Marco Bianchi', 'Andrea Conti', 'Giulia Rossi', 'Elena Ricci'], array_slice($byGoal, 0, 4));

        // 40 â‚¬: Andrea and Elena are within the budget, Giulia (45 â‚¬) and Marco (50 â‚¬) aren't.
        $byBudget = $this->namesFor(['city_id' => $milano, 'budget_max_cents' => 4000]);
        $this->assertSame(['Andrea Conti', 'Elena Ricci', 'Marco Bianchi', 'Giulia Rossi'], array_slice($byBudget, 0, 4));
    }

    public function test_online_clients_get_the_online_trainers_first_whatever_the_city()
    {
        $names = $this->namesFor(['city_id' => $this->cityId('milano'), 'mode' => TrainingMode::Online]);

        $this->assertSame([
            'Chiara Galli', 'Giulia Rossi', 'Andrea Conti', 'Sara Colombo', 'Elena Ricci',
            'Marco Bianchi', 'Luca Ferrari', 'Davide Greco', 'Francesca Marino',
        ], $names);
    }

    public function test_a_sort_chosen_in_the_page_wins_over_the_preferences()
    {
        $names = $this->namesFor(['city_id' => $this->cityId('milano')], ['ordina' => 'prezzo']);

        $this->assertSame('Sara Colombo', $names[0]);
        $this->assertSame('Francesca Marino', $names[8]);
    }

    /**
     * The names of the trainers, in order, for a client with these preferences.
     *
     * @param  array<string, mixed>  $preference
     * @param  array<string, string>  $query
     * @return list<string>
     */
    private function namesFor(array $preference, array $query = []): array
    {
        $client = User::factory()->create();
        $client->clientPreference()->create($preference);

        $names = [];

        $this->actingAs($client)
            ->get(route('trainers.search', $query))
            ->assertOk()
            ->assertInertia(function (Assert $page) use (&$names) {
                $names = array_column($page->toArray()['props']['trainers'], 'name');
            });

        return $names;
    }

    private function cityId(string $slug): int
    {
        return City::query()->where('slug', $slug)->value('id');
    }

    public function test_a_first_free_slot_already_passed_is_computed_again()
    {
        $this->travelTo(CarbonImmutable::parse('2026-10-14 10:00', 'Europe/Rome'));
        // The hourly refresh didn't run: the saved slot is from two days ago.
        $profile = TrainerProfile::query()->where('slug', 'giulia-rossi')->firstOrFail();
        $profile->forceFill(['next_free_slot_at' => CarbonImmutable::parse('2026-10-12 18:00', 'Europe/Rome')])->save();

        $this->get(route('trainers.search', ['nome' => 'giulia']))
            ->assertInertia(fn (Assert $page) => $page
                ->where('trainers.0.name', 'Giulia Rossi')
                ->where('trainers.0.nextSlotLabel', fn (?string $label) => $label === null || ! str_starts_with($label, 'lun 12'))
            );

        $this->assertTrue($profile->refresh()->next_free_slot_at === null || $profile->next_free_slot_at->isFuture());
    }

    public function test_the_free_text_of_the_404_page_becomes_the_search_filters()
    {
        // Disciplines and city anywhere in the text, in any case.
        $this->get(route('trainers.search', ['q' => '  Pilates ROMA ']))
            ->assertRedirect(route('trainers.search', ['city' => 'roma', 'disciplina' => 'pilates']));

        // A discipline of more words.
        $this->get(route('trainers.search', ['q' => 'pesi e bodybuilding milano']))
            ->assertRedirect(route('trainers.search', ['city' => 'milano', 'disciplina' => 'pesi-e-bodybuilding']));

        // The other words: a search by name.
        $this->get(route('trainers.search', ['q' => 'giulia yoga']))
            ->assertRedirect(route('trainers.search', ['disciplina' => 'yoga', 'nome' => 'giulia']));
    }

    /** "Carica altri trainer" on phones: only the next page, merged below the current one. */
    public function test_the_next_page_can_be_merged_below_the_current_one()
    {
        // TrainerSearchController::PER_PAGE.
        TrainerProfile::factory()->approved()->count(12)->create(['visible_in_search' => true]);
        $total = TrainerProfile::query()->published()->count();

        $response = $this->withHeaders([
            'X-Inertia' => 'true',
            'X-Inertia-Version' => (string) app(HandleInertiaRequests::class)->version(request()),
            'X-Inertia-Partial-Component' => 'public/search',
            'X-Inertia-Partial-Data' => 'trainers,pagination',
        ])->get(route('trainers.search', ['pagina' => 2]));

        $response->assertOk()
            ->assertJsonPath('mergeProps', ['trainers'])
            ->assertJsonCount($total - 12, 'props.trainers')
            ->assertJsonPath('props.pagination.currentPage', 2)
            ->assertJsonMissingPath('props.disciplines');
    }
}
