<?php

namespace App\Notifications;

use App\Models\Booking;
use App\Models\User;
use App\Notifications\Concerns\SendsPush;
use App\Support\BookingMailData;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Notification;
use NotificationChannels\WebPush\WebPushMessage;

/**
 * The reminder of a confirmed session, 2 hours before (App\Actions\Bookings\SendSessionReminders),
 * to the client and the friends who joined: only the push, in the bell it would
 * be read too late. Nothing to who turned off "Promemoria prima delle sedute".
 * The trainer gets the evening summary instead (TrainerDailySummary).
 */
class SessionReminder extends Notification implements ShouldQueue
{
    use Queueable, SendsPush;

    /** How long before the start the reminder goes out. */
    public const HOURS = 2;

    public function __construct(public Booking $booking)
    {
        $this->afterCommit();
    }

    /**
     * @return list<string>
     */
    public function via(object $notifiable): array
    {
        if (! $notifiable instanceof User || ! $notifiable->wantsReminders()) {
            return [];
        }

        return $this->pushOnly($notifiable);
    }

    public function toWebPush(User $notifiable): WebPushMessage
    {
        $booking = $this->booking;
        $place = $booking->place_label === '' ? '' : " · {$booking->place_label}";

        return $this->pushMessage(
            'Ti alleni tra '.self::HOURS.' ore',
            'Alle '.BookingMailData::hour($booking).' con '.$booking->trainerProfile->user->name.$place,
            route('client.bookings'),
            "reminder-{$booking->id}",
        );
    }
}
