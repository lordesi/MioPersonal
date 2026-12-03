<?php

namespace Tests\Feature;

use App\Enums\UserRole;
use App\Models\TrainerProfile;
use App\Models\User;
use App\Support\TrainerSlots;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

/** Trainer settings: "Visibilità del profilo", "Contatti per i clienti", "Chiudi il profilo". */
class TrainerProfileSettingsTest extends TestCase
{
    use RefreshDatabase;

    public function test_visibility_and_pause_are_saved()
    {
        CarbonImmutable::setTestNow(CarbonImmutable::parse('2026-10-11 10:00', 'Europe/Rome'));
        $profile = TrainerProfile::factory()->approved()->create();

        $this->actingAs($profile->user)
            ->patch(route('trainer.visibility.update'), [
                'visible_in_search' => false,
                'accepts_new_clients' => true,
                'pause' => '1w',
            ])
            ->assertSessionHasNoErrors();

        $profile->refresh();
        $this->assertFalse($profile->visible_in_search);
        // Bookable again on Sunday 18 October, in Rome.
        $this->assertSame('2026-10-18 00:00', $profile->paused_until?->setTimezone('Europe/Rome')->format('Y-m-d H:i'));

        $this->get(route('trainer.settings'))
            ->assertInertia(fn (Assert $page) => $page
                ->where('visibility', ['visibleInSearch' => false, 'acceptsNewClients' => true, 'acceptsBookings' => true, 'pausedUntil' => '2026-10-18', 'paused' => false])
            );

        // "Riprendi ora"; without "pause" the pause stays as it is.
        $this->patch(route('trainer.visibility.update'), ['visible_in_search' => true, 'accepts_new_clients' => true, 'pause' => 'none']);
        $this->assertNull($profile->refresh()->paused_until);

        CarbonImmutable::setTestNow();
    }

    public function test_chi_puo_prenotarti_nessuno_is_saved_and_hides_the_first_free_slot()
    {
        $profile = TrainerProfile::factory()->approved()->create();
        $switches = ['visible_in_search' => true, 'accepts_new_clients' => false];

        $this->actingAs($profile->user)
            ->patch(route('trainer.visibility.update'), [...$switches, 'accepts_bookings' => false])
            ->assertSessionHasNoErrors();

        $profile->refresh();
        $this->assertFalse($profile->accepts_bookings);
        $this->assertSame('none', $profile->bookableBy());
        $this->assertNull($profile->next_free_slot_at);

        // Without "accepts_bookings" (an older page) it stays as it is.
        $this->patch(route('trainer.visibility.update'), $switches)->assertSessionHasNoErrors();
        $this->assertFalse($profile->refresh()->accepts_bookings);

        $this->patch(route('trainer.visibility.update'), [...$switches, 'accepts_bookings' => true]);
        $this->assertSame('clients', $profile->refresh()->bookableBy());
    }

    public function test_a_pause_until_a_chosen_day()
    {
        CarbonImmutable::setTestNow(CarbonImmutable::parse('2026-10-11 10:00', 'Europe/Rome'));
        $profile = TrainerProfile::factory()->approved()->create();
        $switches = ['visible_in_search' => true, 'accepts_new_clients' => true];

        $this->actingAs($profile->user)
            ->patch(route('trainer.visibility.update'), [...$switches, 'pause' => 'custom', 'pause_until' => '2026-11-08'])
            ->assertSessionHasNoErrors();

        $this->assertSame('2026-11-08 00:00', $profile->refresh()->paused_until?->setTimezone('Europe/Rome')->format('Y-m-d H:i'));

        // Not today, not without a day, not longer than a year.
        $this->patch(route('trainer.visibility.update'), [...$switches, 'pause' => 'custom', 'pause_until' => '2026-10-11'])
            ->assertSessionHasErrors(['pause_until' => 'Scegli un giorno a partire da domani.']);
        $this->patch(route('trainer.visibility.update'), [...$switches, 'pause' => 'custom'])
            ->assertSessionHasErrors('pause_until');
        $this->patch(route('trainer.visibility.update'), [...$switches, 'pause' => 'custom', 'pause_until' => '2027-10-12'])
            ->assertSessionHasErrors(['pause_until' => 'La pausa può durare al massimo un anno.']);

        $this->assertSame('2026-11-08', $profile->refresh()->paused_until?->setTimezone('Europe/Rome')->toDateString());

        CarbonImmutable::setTestNow();
    }

    public function test_riprendi_ora_also_ends_the_pause_without_an_end()
    {
        // refresh(): the rules with a default in the database (e.g. booking_window_days).
        $profile = TrainerProfile::factory()->approved()->bookable()->create()->refresh();
        $profile->forceFill(['paused_at' => now()])->save();
        TrainerSlots::refresh($profile);
        $this->assertFalse(TrainerProfile::published()->whereKey($profile->id)->exists());

        $this->actingAs($profile->user)
            ->patch(route('trainer.visibility.update'), ['visible_in_search' => true, 'accepts_new_clients' => true, 'pause' => 'none'])
            ->assertSessionHasNoErrors();

        $profile->refresh();
        $this->assertNull($profile->paused_at);
        $this->assertTrue(TrainerProfile::published()->whereKey($profile->id)->exists());
        $this->assertNotNull($profile->next_free_slot_at);
    }

    public function test_contacts_for_the_clients_are_saved()
    {
        $profile = TrainerProfile::factory()->create();

        $this->actingAs($profile->user)
            ->patch(route('trainer.contacts.update'), [
                'show_phone' => false,
                'show_email' => true,
                'arrival_notes' => ' Citofono «Studio 3B» ',
            ])
            ->assertSessionHasNoErrors();

        $profile->refresh();
        $this->assertFalse($profile->show_phone);
        $this->assertTrue($profile->show_email);
        $this->assertSame('Citofono «Studio 3B»', $profile->arrival_notes);

        $this->patch(route('trainer.contacts.update'), [
            'show_phone' => true,
            'show_email' => true,
            'arrival_notes' => str_repeat('a', 301),
        ])->assertSessionHasErrors(['arrival_notes' => 'Le indicazioni possono avere al massimo 300 caratteri.']);
    }

    public function test_closing_the_profile_deletes_it_and_the_trainer_becomes_a_client()
    {
        Storage::fake('public');
        Storage::fake('local');
        $profile = TrainerProfile::factory()->create();
        Storage::disk('public')->put('trainers/photo.jpg', 'jpg');
        Storage::disk('local')->put('trainers/certificate.pdf', 'pdf');
        $profile->photos()->create(['path' => 'trainers/photo.jpg', 'is_portrait' => true]);
        $profile->documents()->create(['title' => 'Attestato', 'path' => 'trainers/certificate.pdf']);
        $user = $profile->user;

        $this->actingAs($user)
            ->delete(route('trainer.profile.close'), [])
            ->assertSessionHasErrors('acknowledged');

        $this->delete(route('trainer.profile.close'), ['acknowledged' => true])
            ->assertRedirect(route('account.settings'));

        $this->assertSame(UserRole::Client, $user->refresh()->role);
        $this->assertSame(0, TrainerProfile::count());
        Storage::disk('public')->assertMissing('trainers/photo.jpg');
        Storage::disk('local')->assertMissing('trainers/certificate.pdf');
    }

    public function test_without_a_profile_the_trainer_sections_are_hidden()
    {
        $this->actingAs(User::factory()->trainer()->create())
            ->get(route('trainer.settings'))
            ->assertInertia(fn (Assert $page) => $page
                ->where('visibility', null)
                ->where('contacts', null)
            );

        $this->patch(route('trainer.contacts.update'), ['show_phone' => true, 'show_email' => true])
            ->assertNotFound();
    }
}
