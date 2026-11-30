<?php

namespace Tests\Feature;

use App\Models\City;
use App\Models\Discipline;
use App\Models\User;
use App\Support\CatalogOptions;
use App\Support\MunicipalitySearch;
use Database\Seeders\CatalogSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** Admin · Discipline e città: adding, editing, ordering and hiding. */
class AdminCatalogTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(CatalogSeeder::class);
    }

    private function admin(): User
    {
        return User::factory()->admin()->create();
    }

    public function test_only_admins_can_change_the_catalog()
    {
        $pilates = Discipline::where('slug', 'pilates')->firstOrFail();

        $this->post(route('admin.disciplines.store'), ['name' => 'Acquagym'])
            ->assertRedirect(route('login'));

        foreach ([User::factory()->create(), User::factory()->trainer()->create()] as $user) {
            $this->actingAs($user)
                ->post(route('admin.disciplines.store'), ['name' => 'Acquagym'])
                ->assertForbidden();
            $this->actingAs($user)
                ->patch(route('admin.disciplines.update', $pilates), ['name' => 'X'])
                ->assertForbidden();
        }

        $this->assertDatabaseMissing('disciplines', ['slug' => 'acquagym']);
    }

    public function test_a_new_discipline_goes_at_the_end()
    {
        $this->actingAs($this->admin())
            ->from(route('admin.catalog'))
            ->post(route('admin.disciplines.store'), ['name' => ' Acquagym '])
            ->assertSessionHasNoErrors()
            ->assertRedirect(route('admin.catalog'));

        $acquagym = Discipline::where('slug', 'acquagym')->firstOrFail();
        $this->assertSame('Acquagym', $acquagym->name);
        $this->assertSame((int) Discipline::max('sort'), $acquagym->sort);
        // No category: in "Altro", after the others.
        $this->assertSame(['value' => 'acquagym', 'label' => 'Acquagym', 'category' => 'Altro'], collect(CatalogOptions::disciplines())->last());
    }

    public function test_a_new_discipline_can_go_in_a_category()
    {
        $this->actingAs($this->admin())
            ->from(route('admin.catalog'))
            ->post(route('admin.disciplines.store'), ['name' => 'Acquagym', 'category' => 'Cardio e outdoor'])
            ->assertSessionHasNoErrors();

        $this->assertSame('Cardio e outdoor', Discipline::where('slug', 'acquagym')->value('category'));
        $this->assertContains(['value' => 'acquagym', 'label' => 'Acquagym', 'category' => 'Cardio e outdoor'], CatalogOptions::disciplines());

        $this->actingAs($this->admin())
            ->from(route('admin.catalog'))
            ->post(route('admin.disciplines.store'), ['name' => 'Altra', 'category' => 'Inventata'])
            ->assertSessionHasErrors('category');
    }

    public function test_a_discipline_needs_a_new_name()
    {
        $this->actingAs($this->admin())
            ->from(route('admin.catalog'))
            ->post(route('admin.disciplines.store'), ['name' => 'pilates'])
            ->assertSessionHasErrors('name');
    }

    public function test_renaming_keeps_the_slug_and_hiding_removes_it_from_the_site()
    {
        $pilates = Discipline::where('slug', 'pilates')->firstOrFail();

        $this->actingAs($this->admin())
            ->from(route('admin.catalog'))
            ->patch(route('admin.disciplines.update', $pilates), [
                'name' => 'Pilates matwork',
                'is_active' => '0',
            ])
            ->assertSessionHasNoErrors();

        $pilates->refresh();
        $this->assertSame('Pilates matwork', $pilates->name);
        // The URLs with ?disciplina=pilates keep working.
        $this->assertSame('pilates', $pilates->slug);
        $this->assertFalse($pilates->is_active);
        $this->assertNotContains('pilates', array_column(CatalogOptions::disciplines(), 'value'));
    }

    public function test_the_arrows_swap_two_disciplines_of_the_same_category()
    {
        // Seeded order of "Mente-corpo e mobilità": pilates, yoga, postura…
        $yoga = Discipline::where('slug', 'yoga')->firstOrFail();
        $mindBody = fn () => array_slice(array_column(array_values(array_filter(CatalogOptions::disciplines(), fn (array $discipline) => $discipline['category'] === 'Mente-corpo e mobilità')), 'value'), 0, 3);

        $this->actingAs($this->admin())
            ->post(route('admin.disciplines.move', $yoga), ['direction' => 'up'])
            ->assertSessionHasNoErrors();

        $this->assertSame(['yoga', 'pilates', 'postura'], $mindBody());

        // The first one of its category can't go further up, not even into "Forza" before it.
        $this->actingAs($this->admin())->post(route('admin.disciplines.move', $yoga), ['direction' => 'up']);
        $this->assertSame(['yoga', 'pilates', 'postura'], $mindBody());
        $this->assertSame('functional', CatalogOptions::disciplines()[0]['value']);
    }

    public function test_a_new_city_reads_the_coordinates_copied_from_google_maps()
    {
        $this->actingAs($this->admin())
            ->from(route('admin.catalog'))
            ->post(route('admin.cities.store'), [
                'name' => 'Olbia',
                'province_code' => 'ss',
                'region' => 'Sardegna',
                'coordinates' => ' 40.9233, 9.4974 ',
            ])
            ->assertSessionHasNoErrors();

        $olbia = City::where('slug', 'olbia')->firstOrFail();
        $this->assertSame('SS', $olbia->province_code);
        $this->assertEqualsWithDelta(40.9233, $olbia->lat, 0.00001);
        $this->assertEqualsWithDelta(9.4974, $olbia->lng, 0.00001);
        // No trainer there yet: its page goes to all of Italy.
        $this->get(route('trainers.search', 'olbia'))->assertStatus(301)->assertRedirect(route('trainers.search'));
    }

    public function test_the_coordinates_are_optional_and_two_municipalities_can_share_a_name()
    {
        City::factory()->create(['name' => 'Castro', 'slug' => 'castro', 'province_code' => 'BG', 'region' => 'Lombardia']);

        $this->actingAs($this->admin())
            ->from(route('admin.catalog'))
            ->post(route('admin.cities.store'), ['name' => 'Castro', 'province_code' => 'LE', 'region' => 'Puglia', 'coordinates' => ''])
            ->assertSessionHasNoErrors();

        $castro = City::where('province_code', 'LE')->where('name', 'Castro')->firstOrFail();
        $this->assertSame('castro-le', $castro->slug);
        $this->assertNull($castro->lat);

        // The same name in the same province: no.
        $this->actingAs($this->admin())
            ->from(route('admin.catalog'))
            ->post(route('admin.cities.store'), ['name' => 'Castro', 'province_code' => 'BG', 'region' => 'Lombardia'])
            ->assertSessionHasErrors('name');
    }

    public function test_a_city_needs_valid_coordinates_province_and_region()
    {
        $this->actingAs($this->admin())
            ->from(route('admin.catalog'))
            ->post(route('admin.cities.store'), [
                'name' => 'Milano',
                'province_code' => 'MI',
                'region' => 'Baviera',
                // Paris: outside Italy.
                'coordinates' => '48.8566, 2.3522',
            ])
            ->assertSessionHasErrors(['name', 'region', 'coordinates']);

        $this->actingAs($this->admin())
            ->from(route('admin.catalog'))
            ->post(route('admin.cities.store'), [
                'name' => 'Olbia',
                'province_code' => 'Sassari',
                'region' => 'Sardegna',
            ])
            ->assertSessionHasErrors('province_code');

        $this->actingAs($this->admin())
            ->from(route('admin.catalog'))
            ->post(route('admin.cities.store'), [
                'name' => 'Olbia',
                'province_code' => 'SS',
                'region' => 'Sardegna',
                'coordinates' => 'vicino al mare',
            ])
            ->assertSessionHasErrors('coordinates');

        $this->assertDatabaseMissing('cities', ['slug' => 'olbia']);
    }

    public function test_a_hidden_city_disappears_from_the_menus_and_its_search_page()
    {
        $bergamo = City::where('slug', 'bergamo')->firstOrFail();

        $this->actingAs($this->admin())
            ->from(route('admin.catalog'))
            ->patch(route('admin.cities.update', $bergamo), [
                'name' => 'Bergamo',
                'province_code' => 'BG',
                'region' => 'Lombardia',
                'coordinates' => $bergamo->lat.', '.$bergamo->lng,
                'is_active' => '0',
            ])
            ->assertSessionHasNoErrors();

        $this->assertFalse($bergamo->refresh()->is_active);
        $this->assertNotContains('bergamo', array_column(MunicipalitySearch::search('bergamo'), 'slug'));
        $this->get(route('trainers.search', 'bergamo'))->assertNotFound();
    }
}
