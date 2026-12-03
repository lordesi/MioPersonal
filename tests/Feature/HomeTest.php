<?php

namespace Tests\Feature;

use App\Models\TrainerProfile;
use App\Models\User;
use Carbon\CarbonImmutable;
use Database\Seeders\CatalogSeeder;
use Database\Seeders\DemoTrainerSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class HomeTest extends TestCase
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

    public function test_home_renders_the_public_home_page()
    {
        $this->get(route('home'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page->component('public/home'));
    }

    public function test_a_trainer_keeps_the_dots_of_their_tab_bar_on_the_home()
    {
        // Guests and clients: no trainer's bar.
        $this->get(route('home'))->assertInertia(fn (Assert $page) => $page->where('trainerTabs', null));
        $this->actingAs(User::factory()->create())->get(route('home'))
            ->assertInertia(fn (Assert $page) => $page->where('trainerTabs', null));

        // A trainer of their own: the demo ones have requests waiting (Giulia's from Martina).
        $trainer = TrainerProfile::factory()->approved()->create();
        $this->actingAs($trainer->user)->get(route('home'))
            ->assertInertia(fn (Assert $page) => $page->where('trainerTabs', ['pendingCount' => 0, 'unreadChats' => 0]));
    }

    public function test_home_receives_featured_trainers_in_the_card_format()
    {
        $this->get(route('home'))
            ->assertInertia(fn (Assert $page) => $page
                ->has('trainers.items', 9)
                ->has('trainers.items.0', fn (Assert $trainer) => $trainer
                    ->whereType('slug', 'string')
                    ->whereType('name', 'string')
                    ->whereType('href', 'string')
                    ->whereType('city', 'string')
                    ->whereType('disciplines', 'array')
                    ->whereType('rating', 'double|integer|null')
                    ->whereType('reviewCount', 'integer')
                    ->whereType('priceFromCents', 'integer')
                    ->whereType('nextSlotLabel', 'string')
                    ->has('online')
                    ->whereType('photoUrl', 'string|null')
                    // Guests have no favorites: every heart is empty.
                    ->where('favorite', false)
                )
                // The search is one button ("Cerca un trainer"): no options to send.
                ->missing('disciplines')
                ->missing('cities')
            );
    }

    public function test_the_heart_is_full_for_the_trainers_the_client_saved()
    {
        $client = User::factory()->create();
        $saved = TrainerProfile::query()->published()->orderBy('id')->firstOrFail();
        $client->favoriteTrainers()->attach($saved, ['created_at' => now()]);

        $this->actingAs($client)
            ->get(route('home'))
            ->assertInertia(fn (Assert $page) => $page
                ->where('trainers.items', fn ($trainers) => collect($trainers)->where('favorite', true)->pluck('slug')->all() === [$saved->slug])
            );
    }

    public function test_featured_trainers_never_show_a_first_free_slot_already_passed()
    {
        $this->travelTo(CarbonImmutable::parse('2026-10-14 10:00', 'Europe/Rome'));
        TrainerProfile::query()->published()->update(['next_free_slot_at' => CarbonImmutable::parse('2026-10-12 18:00', 'Europe/Rome')->utc()]);

        $this->get(route('home'))->assertOk();

        $this->assertSame(0, TrainerProfile::query()->published()->where('next_free_slot_at', '<', now())->count());
    }
}
