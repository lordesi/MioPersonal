<?php

namespace App\Notifications;

use App\Models\Booking;
use App\Models\User;
use App\Notifications\Concerns\SendsPush;
use App\Support\BookingMailData;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Notifications\Notification;
use NotificationChannels\WebPush\WebPushMessage;

/**
 * The evening summary of the trainer (App\Actions\Bookings\SendTrainerDailySummaries,
 * at 19:00): one push for the confirmed sessions of tomorrow, instead of one
 * reminder per session. Only the push; nothing to who turned off "Promemoria
 * prima delle sedute".
 */
class TrainerDailySummary extends Notification implements ShouldQueue
{
    use Queueable, SendsPush;

    /**
     * @param  Collection<int, Booking>  $bookings  tomorrow's confirmed sessions, by start
     */
    public function __construct(public Collection $bookings)
    {
        $this->afterCommit();
    }

    /**
     * @return list<string>
     */
    public function via(object $notifiable): array
    {
        if (! $notifiable instanceof User || ! $notifiable->wantsReminders() || $this->bookings->isEmpty()) {
            return [];
        }

        return $this->pushOnly($notifiable);
    }

    public function toWebPush(User $notifiable): WebPushMessage
    {
        /** @var Booking $first */
        $first = $this->bookings->first();
        /** @var Booking $last */
        $last = $this->bookings->last();
        $count = $this->bookings->count();

        [$title, $body] = $count === 1
            ? ['Domani hai una seduta', BookingMailData::hour($first).' con '.self::client($first).' · '.$first->service_name]
            : ["Domani hai {$count} sedute", 'Prima alle '.BookingMailData::hour($first).' con '.self::client($first).'. Ultima alle '.BookingMailData::hour($last).'.'];

        return $this->pushMessage($title, $body, route('trainer.calendar'), 'trainer-summary-'.$first->starts_at->timezone('Europe/Rome')->toDateString());
    }

    /** "Luca M.", or the name the trainer wrote for someone without an account. */
    private static function client(Booking $booking): string
    {
        return $booking->client?->publicName() ?? $booking->trainerClient->name ?? 'un cliente';
    }
}
