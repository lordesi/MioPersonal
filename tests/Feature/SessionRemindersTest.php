<?php

namespace Tests\Feature;

use App\Enums\BookingActor;
use App\Models\Booking;
use App\Models\TrainerProfile;
use App\Models\User;
use App\Notifications\SessionReminder;
use App\Notifications\TrainerDailySummary;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use NotificationChannels\WebPush\WebPushChannel;
use Tests\TestCase;

/**
 * "bookings:remind": 2 hours before a confirmed session, to the client.
 * "bookings:summary": in the evening, to the trainer, the sessions of tomorrow.
 */
class SessionRemindersTest extends TestCase
{
    use RefreshDatabase;

    /** Monday 19 October 2026, 10:00 in Rome. */
    private CarbonImmutable $now;

    protected function setUp(): void
    {
        parent::setUp();

        Notification::fake();
        $this->now = CarbonImmutable::parse('2026-10-19 10:00', 'Europe/Rome');
        $this->travelTo($this->now);
    }

    /** Confirmed two days ago, starting `$minutes` from now. */
    private function confirmedSession(int $minutes, array $attributes = []): Booking
    {
        return Booking::factory()
            ->confirmed()
            ->at($this->now->addMinutes($minutes))
            ->create(['confirmed_at' => $this->now->subDays(2), ...$attributes]);
    }

    private function remind(): void
    {
        $this->artisan('bookings:remind')->assertSuccessful();
    }

    public function test_two_hours_before_only_the_client_is_reminded_once()
    {
        $booking = $this->confirmedSession(90);
        // Only a push: without a device there is nothing to send.
        $booking->client?->updatePushSubscription('https://fcm.googleapis.com/fcm/send/abc', 'key', 'token', 'aes128gcm');

        $this->remind();
        $this->remind();

        Notification::assertSentToTimes($booking->client, SessionReminder::class, 1);
        Notification::assertNotSentTo($booking->trainerProfile->user, SessionReminder::class);
        $this->assertNotNull($booking->fresh()->reminded_soon_at);
    }

    public function test_nothing_the_day_before()
    {
        $this->confirmedSession(23 * 60);

        $this->remind();

        Notification::assertNothingSent();
    }

    public function test_a_session_confirmed_inside_the_window_gets_no_reminder()
    {
        // Booked half an hour ago for an hour from now: the confirmation just arrived.
        $booking = $this->confirmedSession(60, ['confirmed_at' => $this->now->subMinutes(30)]);

        $this->remind();

        Notification::assertNothingSent();
        // Handled, so it's not looked at again.
        $this->assertNotNull($booking->fresh()->reminded_soon_at);
    }

    public function test_requests_and_cancelled_sessions_get_no_reminder()
    {
        Booking::factory()->at($this->now->addHour())->create();
        $this->confirmedSession(60)->cancel(BookingActor::Client);

        $this->remind();

        Notification::assertNothingSent();
    }

    public function test_moving_the_session_brings_the_reminder_back()
    {
        $booking = $this->confirmedSession(90);
        $this->remind();

        // As "Sposta" does: the end and the blocked time move with the start.
        $booking->refresh()->update(['starts_at' => $this->now->addHours(22), 'ends_at' => $this->now->addHours(23), 'blocked_until' => $this->now->addHours(23)]);

        $this->assertNull($booking->fresh()->reminded_soon_at);
    }

    public function test_only_the_push_never_the_bell_nor_an_email()
    {
        $booking = $this->confirmedSession(90);
        /** @var User $client */
        $client = $booking->client;
        $reminder = new SessionReminder($booking);

        // Without a device: nothing (in the bell it would be read too late).
        $this->assertSame([], $reminder->via($client));

        $client->updatePushSubscription('https://fcm.googleapis.com/fcm/send/abc', 'key', 'token', 'aes128gcm');
        $this->assertSame([WebPushChannel::class], $reminder->via($client->fresh()));

        $client->forceFill(['notification_settings' => ['reminders' => false]])->save();
        $this->assertSame([], $reminder->via($client->fresh()));
    }

    public function test_the_reminder_text()
    {
        $booking = $this->confirmedSession(90, ['place_label' => 'Studio · Milano']);
        /** @var User $client */
        $client = $booking->client;
        $trainer = $booking->trainerProfile->user;

        $push = (new SessionReminder($booking))->toWebPush($client)->toArray();

        $this->assertSame('Ti alleni tra 2 ore', $push['title']);
        $this->assertSame("Alle 11:30 con {$trainer->name} · Studio · Milano", $push['body']);
        $this->assertSame(route('client.bookings'), $push['data']['url']);
    }

    public function test_the_evening_summary_tells_the_trainer_the_sessions_of_tomorrow()
    {
        $profile = TrainerProfile::factory()->create();
        $tomorrow = $this->now->addDay()->startOfDay();
        $first = Booking::factory()->for($profile)->confirmed()->at($tomorrow->setTime(9, 0))->create();
        Booking::factory()->for($profile)->confirmed()->at($tomorrow->setTime(18, 30))->create();
        // Not counted: a request, a session of today, one of the day after tomorrow.
        Booking::factory()->for($profile)->at($tomorrow->setTime(12, 0))->create();
        Booking::factory()->for($profile)->confirmed()->at($this->now->addHours(3))->create();
        Booking::factory()->for($profile)->confirmed()->at($tomorrow->addDay()->setTime(9, 0))->create();
        $profile->user->updatePushSubscription('https://fcm.googleapis.com/fcm/send/abc', 'key', 'token', 'aes128gcm');

        $this->artisan('bookings:summary')->assertSuccessful();

        Notification::assertSentToTimes($profile->user, TrainerDailySummary::class, 1);
        Notification::assertSentTo($profile->user, TrainerDailySummary::class, function (TrainerDailySummary $summary) use ($profile, $first) {
            $push = $summary->toWebPush($profile->user)->toArray();

            return $push['title'] === 'Domani hai 2 sedute'
                && $push['body'] === "Prima alle 09:00 con {$first->client?->publicName()}. Ultima alle 18:30.";
        });
    }

    public function test_one_session_tomorrow_says_who_and_what()
    {
        $booking = $this->confirmedSession(24 * 60, ['service_name' => 'Seduta singola']);
        $trainer = $booking->trainerProfile->user;
        $trainer->updatePushSubscription('https://fcm.googleapis.com/fcm/send/abc', 'key', 'token', 'aes128gcm');

        $this->artisan('bookings:summary')->assertSuccessful();

        Notification::assertSentTo($trainer, TrainerDailySummary::class, function (TrainerDailySummary $summary) use ($trainer, $booking) {
            $push = $summary->toWebPush($trainer)->toArray();

            return $push['title'] === 'Domani hai una seduta'
                && $push['body'] === "10:00 con {$booking->client?->publicName()} · Seduta singola";
        });
    }

    public function test_the_summary_is_only_a_push_and_has_the_reminders_switch()
    {
        $booking = $this->confirmedSession(24 * 60);
        $trainer = $booking->trainerProfile->user;
        $summary = new TrainerDailySummary(Booking::query()->whereKey($booking->id)->get());

        $this->assertSame([], $summary->via($trainer));

        $trainer->updatePushSubscription('https://fcm.googleapis.com/fcm/send/abc', 'key', 'token', 'aes128gcm');
        $this->assertSame([WebPushChannel::class], $summary->via($trainer->fresh()));

        $trainer->forceFill(['notification_settings' => ['reminders' => false]])->save();
        $this->assertSame([], $summary->via($trainer->fresh()));
    }
}
