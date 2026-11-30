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
 * The notification (bell inside the site, and the push with a device) to the
 * client when the session is confirmed: by the trainer from "Richieste", or at
 * once by "Conferma automatica". No email.
 *
 * Queued, and sent only once the confirmation is saved (afterCommit).
 */
class BookingConfirmed extends Notification implements ShouldQueue
{
    use Queueable, SendsPush;

    protected function pushCategory(): PushCategory
    {
        return PushCategory::Bookings;
    }

    public function __construct(public Booking $booking)
    {
        $this->afterCommit();
    }

    /**
     * @return list<string>
     */
    public function via(object $notifiable): array
    {
        return $this->inAppAndPush($notifiable);
    }

    public function toWebPush(User $notifiable): WebPushMessage
    {
        $booking = $this->booking;

        return $this->pushMessage(
            'Seduta confermata',
            BookingMailData::day($booking).' alle '.BookingMailData::hour($booking).' con '.$booking->trainerProfile->user->name
                .($booking->place_label === '' ? '' : " · {$booking->place_label}"),
            route('client.bookings'),
            "booking-{$booking->id}",
        );
    }
}
