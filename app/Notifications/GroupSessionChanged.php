<?php

namespace App\Notifications;

use App\Enums\PushCategory;
use App\Models\GroupSession;
use App\Models\User;
use App\Notifications\Concerns\SendsPush;
use App\Support\BookingMailData;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Notification;
use NotificationChannels\WebPush\WebPushMessage;

/**
 * "Eventi": to the clients with a place, when the organizer cancels the event
 * or moves it (bell and push), or when a lesson that was called off takes
 * place again (only the bell). No email.
 */
class GroupSessionChanged extends Notification implements ShouldQueue
{
    use Queueable, SendsPush;

    public const CANCELLED = 'cancelled';

    public const MOVED = 'moved';

    public const RESTORED = 'restored';

    public function __construct(public GroupSession $session, public string $kind)
    {
        $this->afterCommit();
    }

    protected function pushCategory(): PushCategory
    {
        return PushCategory::Events;
    }

    /**
     * @return list<string>
     */
    public function via(object $notifiable): array
    {
        // "Si farà" only tells the place is still there.
        return $this->kind === self::RESTORED ? ['database'] : $this->inAppAndPush($notifiable);
    }

    public function toWebPush(User $notifiable): WebPushMessage
    {
        $session = $this->session;
        $when = BookingMailData::when($session->starts_at);

        [$title, $body] = match ($this->kind) {
            self::CANCELLED => ["{$session->title} è stato annullato", $when],
            self::MOVED => ["{$session->title} cambia orario", "Ora è {$when}"],
            default => ["{$session->title} si farà", "{$when} · {$session->placeLabel()}"],
        };

        return $this->pushMessage($title, $body, route('events.show', $session->slug), "event-{$session->id}");
    }
}
