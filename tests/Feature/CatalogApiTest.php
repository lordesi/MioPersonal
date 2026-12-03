<?php

namespace Tests\Feature;

use App\Models\City;
use App\Models\Discipline;
use App\Models\Goal;
use Database\Seeders\CatalogSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** /api/disciplines, /api/goals and /api/municipalities: the catalog from the database. */
class CatalogApiTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(CatalogSeeder::class);
    }

    public function test_the_disciplines_come_grouped_by_category()
    {
        Discipline::where('slug', 'mma')->update(['is_active' => false]);

        $response = $this->getJson(route('api.disciplines'))
            ->assertOk()
            ->assertHeader('Cache-Control', 'max-age=3600, public');

        $groups = $response->json('data');
        $this->assertSame(Discipline::CATEGORIES, array_column($groups, 'category'));
        $this->assertSame(['slug' => 'functional', 'name' => 'Functional', 'sort_order' => 1], $groups[0]['disciplines'][0]);

        $combat = collect($groups)->firstWhere('category', 'Combattimento');
        $this->assertSame(['boxe', 'kickboxing-e-muay-thai', 'arti-marziali-judo-karate-bjj'], array_column($combat['disciplines'], 'slug'));
    }

    public function test_the_goals_are_the_active_ones_in_order()
    {
        Goal::where('slug', 'beginner')->firstOrFail()->update(['is_active' => false]);

        $goals = $this->getJson(route('api.goals'))->assertOk()->json('data');

        $this->assertCount(11, $goals);
        $this->assertSame(['slug' => 'weight_loss', 'name' => 'Dimagrimento', 'sort_order' => 1], $goals[0]);
        $this->assertNotContains('beginner', array_column($goals, 'slug'));
    }

    public function test_the_nearest_municipality_is_the_one_whose_center_is_closest()
    {
        City::factory()->create(['name' => 'Bussero', 'slug' => 'bussero', 'province_code' => 'MI', 'region' => 'Lombardia', 'istat_code' => '015040', 'lat' => 45.53333, 'lng' => 9.36667]);
        City::factory()->create(['name' => 'Agrate Brianza', 'slug' => 'agrate-brianza', 'province_code' => 'MB', 'region' => 'Lombardia', 'istat_code' => '108001', 'lat' => 45.57833, 'lng' => 9.35222]);

        // Bussero, not the capital Monza (CatalogSeeder) nor Agrate a few km north.
        $this->getJson(route('api.nearest-municipality', ['lat' => 45.53, 'lng' => 9.37]))
            ->assertOk()
            ->assertJsonPath('data.slug', 'bussero')
            ->assertJsonPath('data.label', 'Bussero (MI)');

        $this->getJson(route('api.nearest-municipality', ['lat' => 45.58, 'lng' => 9.35]))
            ->assertJsonPath('data.slug', 'agrate-brianza');

        // At sea, far from every municipality.
        $this->getJson(route('api.nearest-municipality', ['lat' => 40.0, 'lng' => 5.0]))
            ->assertOk()
            ->assertJsonPath('data', null);

        $this->getJson(route('api.nearest-municipality', ['lat' => 'north']))->assertUnprocessable();
    }

    public function test_the_municipalities_are_found_by_the_start_of_a_word_without_case_or_accents()
    {
        City::factory()->create(['name' => 'Bergamasco', 'slug' => 'bergamasco', 'province_code' => 'AL', 'region' => 'Piemonte', 'istat_code' => '006013']);
        City::factory()->create(['name' => 'Castro', 'slug' => 'castro-le', 'province_code' => 'LE', 'region' => 'Puglia', 'istat_code' => '075020']);
        City::factory()->create(['name' => 'Castro', 'slug' => 'castro-bg', 'province_code' => 'BG', 'region' => 'Lombardia', 'istat_code' => '016065']);
        City::factory()->create(['name' => 'Spenta', 'slug' => 'spenta', 'is_active' => false]);

        City::factory()->create(['name' => 'Castrocielo', 'slug' => 'castrocielo', 'province_code' => 'FR', 'region' => 'Lazio', 'istat_code' => '060020']);

        // Names starting so: the capital first.
        $found = $this->getJson(route('api.municipalities', ['q' => 'BERGAM']))->assertOk()->json('data');
        $this->assertSame(['Bergamo (BG)', 'Bergamasco (AL)'], array_column(array_slice($found, 0, 2), 'label'));
        $this->assertSame(['istat_code' => '016024', 'slug' => 'bergamo', 'name' => 'Bergamo', 'province_code' => 'BG', 'label' => 'Bergamo (BG)'], $found[0]);

        // Accents and apostrophes don't count; a word in the middle counts.
        $this->assertSame('forli', $this->getJson(route('api.municipalities', ['q' => 'forli']))->json('data.0.slug'));
        City::factory()->create(['name' => "Aquila d'Arroscia", 'slug' => 'aquila-d-arroscia', 'province_code' => 'IM', 'region' => 'Liguria', 'istat_code' => '008002']);
        // The capital found by a word of its name comes before a name starting so.
        $this->assertSame(['l-aquila', 'aquila-d-arroscia'], array_column($this->getJson(route('api.municipalities', ['q' => 'aquila']))->json('data'), 'slug'));
        $this->assertSame('l-aquila', $this->getJson(route('api.municipalities', ['q' => "l'aq"]))->json('data.0.slug'));

        // The same name before the longer ones; two municipalities with the same name: the province tells them apart.
        $castro = $this->getJson(route('api.municipalities', ['q' => 'castro']))->json('data');
        $this->assertEqualsCanonicalizing(['Castro (LE)', 'Castro (BG)'], array_column(array_slice($castro, 0, 2), 'label'));
        $this->assertSame('Castrocielo (FR)', $castro[2]['label']);

        // Too short, a switched off one, the limit.
        $this->assertSame([], $this->getJson(route('api.municipalities', ['q' => 'b']))->json('data'));
        $this->assertSame([], $this->getJson(route('api.municipalities', ['q' => 'spenta']))->json('data'));
        $this->assertCount(2, $this->getJson(route('api.municipalities', ['q' => 'ma', 'limit' => 2]))->json('data'));
        $this->getJson(route('api.municipalities', ['q' => 'ma', 'limit' => 500]))->assertUnprocessable();
    }

    public function test_the_names_of_chosen_municipalities()
    {
        $found = $this->getJson(route('api.municipalities', ['slugs' => 'roma,bergamo,inventata']))->assertOk()->json('data');

        $this->assertSame(['Bergamo (BG)', 'Roma (RM)'], array_column($found, 'label'));
    }

    public function test_a_change_in_the_catalog_is_seen_at_once()
    {
        $this->assertSame('Roma (RM)', $this->getJson(route('api.municipalities', ['q' => 'roma']))->json('data.0.label'));
        $this->assertContains('functional', array_column($this->getJson(route('api.disciplines'))->json('data.0.disciplines'), 'slug'));

        City::where('slug', 'roma')->firstOrFail()->update(['name' => 'Roma Capitale']);
        Discipline::where('slug', 'functional')->firstOrFail()->update(['is_active' => false]);

        $this->assertSame('Roma Capitale (RM)', $this->getJson(route('api.municipalities', ['q' => 'roma']))->json('data.0.label'));
        $this->assertNotContains('functional', array_column($this->getJson(route('api.disciplines'))->json('data.0.disciplines'), 'slug'));
    }
}
