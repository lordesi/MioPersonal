<?php

namespace Tests\Feature;

use App\Models\Discipline;
use App\Models\Goal;
use App\Models\User;
use Database\Seeders\CatalogSeeder;
use Database\Seeders\DisciplineSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** The goals and the disciplines live in the database: one list for the whole site. */
class GoalsAndDisciplinesTest extends TestCase
{
    use RefreshDatabase;

    public function test_the_goals_keep_the_old_slugs_and_are_never_health_data()
    {
        // Created by the migration: every database has them.
        $this->assertSame(
            ['weight_loss', 'muscle', 'posture', 'athletic', 'endurance', 'wellbeing', 'strength_gain', 'mobility', 'recomposition', 'competition', 'beginner', 'over_60'],
            Goal::orderBy('sort_order')->pluck('slug')->all(),
        );

        foreach (Goal::pluck('name') as $name) {
            $this->assertDoesNotMatchRegularExpression('/infortun|gravidanz|parto|schiena|dolor|patolog|riabilit/i', $name);
        }
    }

    public function test_every_discipline_has_a_category()
    {
        $this->seed(CatalogSeeder::class);

        $this->assertSame(0, Discipline::whereNull('category')->count());
        $this->assertSame([], array_diff(Discipline::distinct()->pluck('category')->all(), Discipline::CATEGORIES));
        $this->assertSame('Combattimento', Discipline::where('slug', 'boxe')->value('category'));
        $this->assertSame('arti-marziali-judo-karate-bjj', Discipline::where('name', 'Arti marziali (Judo, Karate, BJJ)')->value('slug'));
    }

    public function test_the_seeder_adds_the_new_disciplines_and_keeps_what_the_team_changed()
    {
        // A database from before the categories, with a name changed by the team.
        $this->seed(CatalogSeeder::class);
        Discipline::query()->update(['category' => null]);
        Discipline::where('slug', 'pilates')->update(['name' => 'Pilates matwork', 'sort' => 5]);
        Discipline::where('slug', 'nuoto')->delete();

        (new DisciplineSeeder)->run();

        $pilates = Discipline::where('slug', 'pilates')->firstOrFail();
        $this->assertSame('Pilates matwork', $pilates->name);
        $this->assertSame(5, $pilates->sort);
        $this->assertSame('Mente-corpo e mobilità', $pilates->category);
        $this->assertSame('Cardio e outdoor', Discipline::where('slug', 'nuoto')->value('category'));
        $this->assertSame(27, Discipline::count());
    }

    public function test_trainers_and_clients_choose_among_the_goals_of_the_table()
    {
        $this->seed(CatalogSeeder::class);
        $client = User::factory()->create();

        $this->actingAs($client)
            ->from(route('client.profile.edit'))
            ->put(route('client.profile.update'), ['goal' => 'over_60'])
            ->assertSessionHasNoErrors();
        $this->assertSame('over_60', $client->clientPreference()->firstOrFail()->goal);

        // A goal the team switched off is no longer a choice.
        Goal::where('slug', 'mobility')->firstOrFail()->update(['is_active' => false]);
        $this->actingAs($client)
            ->from(route('client.profile.edit'))
            ->put(route('client.profile.update'), ['goal' => 'mobility'])
            ->assertSessionHasErrors('goal');

        // The search reads the list too.
        $this->get(route('trainers.search', ['obiettivo' => 'recomposition,mobility']))
            ->assertInertia(fn ($page) => $page->where('filters.obiettivo', ['recomposition']));
    }
}
