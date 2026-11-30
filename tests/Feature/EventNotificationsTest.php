<?php

namespace Tests\Feature;

use App\Models\GroupSession;
use App\Models\User;
use App\Notifications\GroupSessionChanged;
use App\Notifications\GroupSessionHostInvited;
use App\Notifications\GroupSessionJoined;
use App\Notifications\GroupSessionReminder;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use NotificationChannels\WebPush\WebPushChannel;
use Tests\TestCase;

/** The texts of the notifications of "Eventi" (switched off for now, config/features.php). */
class EventNotificationsTest extends TestCase
{
    use RefreshDatabase;

    private GroupSession $session;

    private User $client;

    protected function setUp(): void
    {
        parent::setUp();

        $this->travelTo(CarbonImmutable::parse('2026-10-19 08:00', 'Europe/Rome'));
        $start = CarbonImmutable::parse('2026-10-22 18:30', 'Europe/Rome')->utc();
        $this->session = GroupSession::factory()->create(['title' => 'Yoga al parco', 'starts_at' => $start, 'ends_at' => $start->addHour()]);
        $this->client = User::factory()->create();
    }

    /**
     * @return array{title: string, body: string}
     */
    private function push(object $notification): array
    {
        $push = $notification->toWebPush($this->client)->toArray();

        return ['title' => $push['title'], 'body' => $push['body']];
    }

    public function test_the_place_and_the_invitation()
    {
        $place = $this->session->placeLabel();

        $this->assertSame(['title' => 'Sei iscritto a Yoga al parco', 'body' => "gio 22 ott alle 18:30 · {$place}"], $this->push(new GroupSessionJoined($this->session)));
        $this->assertSame(
            ['title' => 'Palestra Fit ti invita a organizzare Yoga al parco', 'body' => 'gio 22 ott alle 18:30'],
            $this->push(new GroupSessionHostInvited($this->session, 'Palestra Fit', 'trainer.events')),
        );
    }

    public function test_the_changes()
    {
        $this->assertSame(['title' => 'Yoga al parco è stato annullato', 'body' => 'gio 22 ott alle 18:30'], $this->push(new GroupSessionChanged($this->session, GroupSessionChanged::CANCELLED)));
        $this->assertSame(['title' => 'Yoga al parco cambia orario', 'body' => 'Ora è gio 22 ott alle 18:30'], $this->push(new GroupSessionChanged($this->session, GroupSessionChanged::MOVED)));
        $this->assertSame('Yoga al parco si farà', $this->push(new GroupSessionChanged($this->session, GroupSessionChanged::RESTORED))['title']);
    }

    public function test_the_reminder_is_only_a_push()
    {
        $reminder = new GroupSessionReminder($this->session);

        $this->assertSame([], $reminder->via($this->client));
        $this->client->updatePushSubscription('https://fcm.googleapis.com/fcm/send/abc', 'key', 'token', 'aes128gcm');
        $this->assertSame([WebPushChannel::class], $reminder->via($this->client->fresh()));
        $this->assertSame(
            ['title' => 'Yoga al parco tra 2 ore', 'body' => 'Alle 18:30 · '.$this->session->placeLabel()],
            $this->push($reminder),
        );
    }
}
