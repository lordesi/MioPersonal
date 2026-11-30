<?php

namespace App\Notifications;

use App\Enums\PushCategory;
use App\Models\Booking;
use App\Models\User;
use App\Notifications\Concerns\SendsPush;
use App\Support\BookingMailData;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Notification;
use NotificationChannels\WebPush\WebPushMessage;

/**
 * "Invita un amico": to the booker, when a friend joins the session with the
 * link. Only in the bell, no push. Queued, sent once the place is saved (afterCommit).
 */
class GuestJoined extends Notification implements ShouldQueue
{
    use Queueable, SendsPush;

    protected function pushCategory(): PushCategory
    {
        return PushCategory::Bookings;
    }

    public function __construct(public Booking $booking, public User $guest)
    {
        $this->afterCommit();
    }

    /**
     * @return list<string>
     */
    public function via(object $notifiable): array
    {
        return ['database'];
    }

    public function toWebPush(User $notifiable): WebPushMessage
    {
        return $this->pushMessage(
            "{$this->guest->first_name} si allena con te",
            BookingMailData::day($this->booking).' alle '.BookingMailData::hour($this->booking).' con '.$this->booking->trainerProfile->user->name,
            route('client.bookings'),
            "booking-{$this->booking->id}-guests",
        );
    }
}
