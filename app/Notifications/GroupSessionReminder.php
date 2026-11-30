<?php

namespace App\Notifications;

use App\Models\GroupSession;
use App\Models\User;
use App\Notifications\Concerns\SendsPush;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Notification;
use NotificationChannels\WebPush\WebPushMessage;

/**
 * "Eventi": to the clients with a place, 2 hours before (SessionReminder::HOURS).
 * Only the push: in the bell it would be read too late.
 */
class GroupSessionReminder extends Notification implements ShouldQueue
{
    use Queueable, SendsPush;

    public function __construct(public GroupSession $session)
    {
        $this->afterCommit();
    }

    /**
     * @return list<string>
     */
    public function via(object $notifiable): array
    {
        return $this->pushOnly($notifiable);
    }

    public function toWebPush(User $notifiable): WebPushMessage
    {
        return $this->pushMessage(
            "{$this->session->title} tra ".SessionReminder::HOURS.' ore',
            'Alle '.$this->session->starts_at->timezone('Europe/Rome')->format('H:i').' · '.$this->session->placeLabel(),
            route('events.show', $this->session->slug),
            "event-{$this->session->id}",
        );
    }
}
