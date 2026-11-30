<?php

namespace Tests\Feature;

use App\Enums\BookingStatus;
use App\Models\Booking;
use App\Models\TrainerProfile;
use App\Models\User;
use App\Notifications\ConfirmNewEmail;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Notifications\AnonymousNotifiable;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\URL;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class AccountSettingsTest extends TestCase
{
    use RefreshDatabase;

    public function test_guests_are_redirected_to_the_login_page()
    {
        $this->get(route('account.settings'))->assertRedirect(route('login'));
    }

    public function test_page_shows_the_account()
    {
        $user = User::factory()->create(['first_name' => 'Lorenzo', 'last_name' => 'De Simone', 'phone' => '+393475218846']);

        $this->actingAs($user)
            ->get(route('account.settings'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('client/settings')
                ->where('account.firstName', 'Lorenzo')
                ->where('account.lastName', 'De Simone')
                ->where('account.phone', '+393475218846')
                ->where('account.email', $user->email)
                ->where('account.hasPassword', true)
                ->where('account.passwordChangedAt', null)
                ->has('account.providers', 1)
                // Removed from the page: devices. "Notifiche": the reminders and the kinds of push of a client.
                ->missing('account.devices')
                ->where('account.notifications.reminders', true)
                ->where('account.notifications.push.0.key', 'bookings')
                ->where('account.notifications.push.0.enabled', true)
                ->has('account.notifications.push', 5)
            );
    }

    public function test_name_is_still_first_and_last_name_together()
    {
        $user = User::factory()->create(['name' => 'Lorenzo De Simone']);

        $this->assertSame('Lorenzo', $user->first_name);
        $this->assertSame('De Simone', $user->last_name);
        $this->assertSame('Lorenzo De Simone', $user->refresh()->name);
        $this->assertSame('Lorenzo De Simone', $user->toArray()['name']);
    }

    public function test_personal_data_saves_name_surname_and_phone()
    {
        $user = User::factory()->create();

        $this->actingAs($user)
            ->from(route('account.settings'))
            ->patch(route('account.personal.update'), [
                'first_name' => ' Luca ',
                'last_name' => 'Moretti',
                'phone' => '347 521 8846',
            ])
            ->assertSessionHasNoErrors()
            ->assertRedirect(route('account.settings'));

        $user->refresh();
        $this->assertSame('Luca', $user->first_name);
        $this->assertSame('Moretti', $user->last_name);
        $this->assertSame('+393475218846', $user->phone);
    }

    public function test_the_phone_can_not_be_removed()
    {
        $user = User::factory()->create(['phone' => '+393475218846']);

        $this->actingAs($user)
            ->from(route('account.settings'))
            ->patch(route('account.personal.update'), ['first_name' => 'Luca', 'last_name' => 'Moretti', 'phone' => ''])
            ->assertSessionHasErrors('phone');

        $this->assertSame('+393475218846', $user->refresh()->phone);
    }

    public function test_the_phone_must_have_10_digits()
    {
        $user = User::factory()->create(['phone' => '+393475218846']);

        $this->actingAs($user)
            ->from(route('account.settings'))
            ->patch(route('account.personal.update'), ['first_name' => 'Luca', 'last_name' => 'Moretti', 'phone' => '333 000 00000'])
            ->assertSessionHasErrors('phone');

        $this->assertSame('+393475218846', $user->refresh()->phone);
    }

    public function test_the_own_phone_can_be_kept_but_not_another_accounts()
    {
        $user = User::factory()->create(['phone' => '+393475218846']);
        User::factory()->create(['phone' => '+393512349087']);

        // Saving again with the same number: it is the user's own.
        $this->actingAs($user)
            ->from(route('account.settings'))
            ->patch(route('account.personal.update'), ['first_name' => 'Luca', 'last_name' => 'Moretti', 'phone' => '347 521 8846'])
            ->assertSessionHasNoErrors();

        $this->actingAs($user)
            ->from(route('account.settings'))
            ->patch(route('account.personal.update'), ['first_name' => 'Luca', 'last_name' => 'Moretti', 'phone' => '351 234 9087'])
            ->assertSessionHasErrors(['phone' => 'Esiste già un account con questo numero.']);

        $this->assertSame('+393475218846', $user->refresh()->phone);
    }

    public function test_personal_data_requires_name_surname_and_phone()
    {
        $this->actingAs(User::factory()->create())
            ->from(route('account.settings'))
            ->patch(route('account.personal.update'), ['first_name' => '', 'last_name' => '', 'phone' => ''])
            ->assertSessionHasErrors(['first_name', 'last_name', 'phone']);
    }

    public function test_the_old_notification_switches_can_not_be_changed_anymore()
    {
        $user = User::factory()->create();

        // "Notifiche" is back with the reminders only: the old switches are not saved.
        $this->actingAs($user)->patch('/impostazioni/notifiche', ['news' => true])->assertSessionHasErrors('reminders');
        $this->assertNull($user->fresh()->notification_settings);
    }

    public function test_email_change_sends_the_link_to_the_new_address_and_waits()
    {
        Notification::fake();
        $user = User::factory()->create(['email' => 'vecchia@esempio.it']);

        $this->actingAs($user)
            ->from(route('account.settings'))
            ->post(route('account.email.request'), ['email' => ' Nuova@Esempio.it ', 'current_password' => 'password'])
            ->assertSessionHasNoErrors()
            ->assertRedirect(route('account.settings'));

        $user->refresh();
        $this->assertSame('vecchia@esempio.it', $user->email);
        $this->assertSame('nuova@esempio.it', $user->pending_email);
        Notification::assertSentOnDemand(
            ConfirmNewEmail::class,
            fn (ConfirmNewEmail $notification, array $channels, AnonymousNotifiable $notifiable) => $notifiable->routes['mail'] === 'nuova@esempio.it',
        );

        $this->get(route('account.settings'))
            ->assertInertia(fn (Assert $page) => $page->where('account.pendingEmail', 'nuova@esempio.it'));
    }

    public function test_email_change_needs_the_password_and_a_free_different_address()
    {
        Notification::fake();
        User::factory()->create(['email' => 'presa@esempio.it']);
        $user = User::factory()->create(['email' => 'mia@esempio.it']);

        $this->actingAs($user)
            ->post(route('account.email.request'), ['email' => 'nuova@esempio.it', 'current_password' => 'sbagliata'])
            ->assertSessionHasErrors('current_password');
        $this->post(route('account.email.request'), ['email' => 'presa@esempio.it', 'current_password' => 'password'])
            ->assertSessionHasErrors('email');
        $this->post(route('account.email.request'), ['email' => 'mia@esempio.it', 'current_password' => 'password'])
            ->assertSessionHasErrors('email');

        $this->assertNull($user->fresh()->pending_email);
        Notification::assertNothingSent();
    }

    public function test_who_signed_up_with_google_changes_email_without_a_password()
    {
        Notification::fake();
        $user = User::factory()->create(['password' => null]);

        $this->actingAs($user)
            ->post(route('account.email.request'), ['email' => 'nuova@esempio.it'])
            ->assertSessionHasNoErrors();

        $this->assertSame('nuova@esempio.it', $user->fresh()->pending_email);
    }

    public function test_the_link_changes_the_email()
    {
        $user = User::factory()->create(['email' => 'vecchia@esempio.it']);
        $user->forceFill(['pending_email' => 'nuova@esempio.it', 'email_verified_at' => now()->subYear()])->save();

        $this->actingAs($user)
            ->get($this->confirmLink($user, 'nuova@esempio.it'))
            ->assertRedirect(route('account.settings').'#email');

        $user->refresh();
        $this->assertSame('nuova@esempio.it', $user->email);
        $this->assertNull($user->pending_email);
        $this->assertTrue($user->email_verified_at->isToday());
    }

    public function test_an_old_or_cancelled_link_changes_nothing()
    {
        $user = User::factory()->create(['email' => 'vecchia@esempio.it']);
        $user->forceFill(['pending_email' => 'seconda@esempio.it'])->save();

        // The link of the first address asked, replaced by the second.
        $this->actingAs($user)->get($this->confirmLink($user, 'prima@esempio.it'))->assertRedirect();
        $this->assertSame('vecchia@esempio.it', $user->fresh()->email);

        $this->delete(route('account.email.cancel'))->assertRedirect();
        $this->assertNull($user->fresh()->pending_email);

        $this->get($this->confirmLink($user, 'seconda@esempio.it'))->assertRedirect();
        $this->assertSame('vecchia@esempio.it', $user->fresh()->email);
    }

    public function test_the_link_works_only_signed_and_for_its_account()
    {
        $user = User::factory()->create();
        $user->forceFill(['pending_email' => 'nuova@esempio.it'])->save();
        $other = User::factory()->create();

        $this->actingAs($user)
            ->get(route('account.email.confirm', ['user' => $user->id, 'hash' => sha1('nuova@esempio.it')]))
            ->assertForbidden();

        $this->actingAs($other)->get($this->confirmLink($user, 'nuova@esempio.it'))->assertForbidden();
        $this->assertSame('nuova@esempio.it', $user->fresh()->pending_email);
    }

    private function confirmLink(User $user, string $email): string
    {
        return URL::temporarySignedRoute('account.email.confirm', now()->addHour(), [
            'user' => $user->id,
            'hash' => sha1($email),
        ]);
    }

    public function test_password_changes_with_the_current_one()
    {
        $user = User::factory()->create();

        $this->actingAs($user)
            ->from(route('account.settings'))
            ->put(route('account.password.update'), [
                'current_password' => 'password',
                'password' => 'Una-nuova-password1',
            ])
            ->assertSessionHasNoErrors()
            ->assertRedirect(route('account.settings'));

        $user->refresh();
        $this->assertTrue(Hash::check('Una-nuova-password1', $user->password));
        $this->assertNotNull($user->password_changed_at);
    }

    public function test_changing_the_password_logs_out_the_other_devices()
    {
        $user = User::factory()->create(['remember_token' => 'stolen-token']);

        $this->actingAs($user)
            ->put(route('account.password.update'), [
                'current_password' => 'password',
                'password' => 'Una-nuova-password1',
            ])
            ->assertSessionHasNoErrors()
            ->assertSessionHas('session_version', 1);

        // This device stays in.
        $this->assertAuthenticatedAs($user);
        $this->get(route('account.settings'))->assertOk();
        $this->assertNotSame('stolen-token', $user->fresh()->remember_token);

        // The session opened elsewhere before the change goes back to the login.
        $this->assertOtherDeviceLoggedOut($user);
    }

    public function test_password_does_not_change_with_a_wrong_current_one()
    {
        $user = User::factory()->create();

        $this->actingAs($user)
            ->from(route('account.settings'))
            ->put(route('account.password.update'), [
                'current_password' => 'sbagliata',
                'password' => 'Una-nuova-password1',
            ])
            ->assertSessionHasErrors('current_password');

        $this->assertTrue(Hash::check('password', $user->refresh()->password));
    }

    public function test_password_needs_the_current_one()
    {
        $user = User::factory()->create();

        $this->actingAs($user)
            ->from(route('account.settings'))
            ->put(route('account.password.update'), ['password' => 'Una-nuova-password1'])
            ->assertSessionHasErrors('current_password');

        $this->assertTrue(Hash::check('password', $user->refresh()->password));
    }

    public function test_who_signed_up_with_google_sets_a_password_without_a_current_one()
    {
        $user = User::factory()->create(['password' => null]);

        $this->actingAs($user)
            ->get(route('account.settings'))
            ->assertInertia(fn (Assert $page) => $page->where('account.hasPassword', false));

        $this->from(route('account.settings'))
            ->put(route('account.password.update'), ['password' => 'Una-nuova-password1'])
            ->assertSessionHasNoErrors();

        $this->assertTrue(Hash::check('Una-nuova-password1', $user->refresh()->password));
    }

    /** "Elimina account" lists the trainers of the bookings that would be cancelled. */
    public function test_page_lists_the_trainers_of_the_future_bookings()
    {
        $client = User::factory()->create(['google_id' => '123']);
        $future = Booking::factory()->for($client, 'client')->confirmed()->create();
        Booking::factory()->for($client, 'client')->confirmed()
            ->at(CarbonImmutable::now()->subWeek())->create();

        $this->actingAs($client)
            ->get(route('account.settings'))
            ->assertInertia(fn (Assert $page) => $page
                ->where('pendingBookingTrainers', [$future->trainerProfile->user->name])
                ->where('account.providers.0.name', 'Google')
                ->where('account.providers.0.connected', true)
            );
    }

    public function test_deleting_the_account_cancels_the_future_bookings_and_keeps_the_past_ones()
    {
        $client = User::factory()->create();
        $future = Booking::factory()->for($client, 'client')->create();
        $past = Booking::factory()->for($client, 'client')->confirmed()
            ->at(CarbonImmutable::now()->subWeek())->create();

        $this->actingAs($client)
            ->delete(route('profile.destroy'), ['password' => 'password', 'confirmation' => 'ELIMINA'])
            ->assertSessionHasNoErrors();

        $this->assertSame(BookingStatus::Cancelled, $future->refresh()->status);

        // Deleted for good 30 days later.
        $this->travel(31)->days();
        $this->artisan('users:purge-deleted');

        // The trainer keeps the past session, without the client.
        $this->assertSame(BookingStatus::Confirmed, $past->refresh()->status);
        $this->assertNull($past->client_id);
    }

    public function test_deleting_the_account_needs_elimina()
    {
        $user = User::factory()->create();

        $this->actingAs($user)
            ->delete(route('profile.destroy'), ['password' => 'password', 'confirmation' => 'cancella'])
            ->assertSessionHasErrors(['confirmation' => 'Scrivi ELIMINA per confermare.']);

        $this->assertNotNull($user->fresh());

        // Lower case and spaces are fine.
        $this->delete(route('profile.destroy'), ['password' => 'password', 'confirmation' => ' elimina '])
            ->assertSessionHasNoErrors();

        $this->assertTrue($user->fresh()->hasPendingSelfDeletion());
    }

    public function test_who_signed_up_with_google_deletes_the_account_without_a_password()
    {
        $user = User::factory()->create(['password' => null]);

        $this->actingAs($user)
            ->delete(route('profile.destroy'), ['confirmation' => 'ELIMINA'])
            ->assertSessionHasNoErrors()
            ->assertRedirect('/');

        $this->assertGuest();
        $this->assertTrue($user->fresh()->hasPendingSelfDeletion());
    }

    public function test_deleting_a_trainer_account_removes_the_profile_and_its_files()
    {
        Storage::fake('public');
        Storage::fake('local');
        $profile = TrainerProfile::factory()->create();
        Storage::disk('public')->put('trainers/photo.jpg', 'jpg');
        Storage::disk('local')->put('trainers/certificate.pdf', 'pdf');
        $profile->photos()->create(['path' => 'trainers/photo.jpg', 'is_portrait' => true]);
        $profile->documents()->create(['title' => 'Attestato', 'path' => 'trainers/certificate.pdf']);

        $this->actingAs($profile->user)
            ->delete(route('profile.destroy'), ['password' => 'password', 'confirmation' => 'ELIMINA'])
            ->assertSessionHasNoErrors();

        // Out of the search at once, deleted for good 30 days later.
        $this->assertSame(0, TrainerProfile::query()->published()->count());
        $this->travel(31)->days();
        $this->artisan('users:purge-deleted');

        $this->assertSame(0, TrainerProfile::count());
        Storage::disk('public')->assertMissing('trainers/photo.jpg');
        Storage::disk('local')->assertMissing('trainers/certificate.pdf');
    }
}
