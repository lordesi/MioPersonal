<?php

namespace App\Notifications;

use App\Enums\BookingActor;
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
 * A session changes, and the other side is told (bell and push, no email):
 * - 'cancelled-by-trainer' → the client;
 * - 'cancelled-by-client'  → the trainer;
 * - 'guest-cancelled'      → the friends invited ("Invita un amico"): the session won't take place;
 * - 'proposed'             → the client: the trainer proposes another time;
 * - 'trainer-proposed'     → the client: the trainer put a session in the calendar ("Aggiungi seduta");
 * - 'accepted' / 'declined' → the trainer: the client's answer to the new time;
 * - 'proposal-accepted' / 'proposal-declined' → the trainer: the client's answer to the session proposed.
 *
 * Queued, and sent only once the change is saved (afterCommit).
 */
class BookingChanged extends Notification implements ShouldQueue
{
    use Queueable, SendsPush;

    /** The kinds that say the session won't take place. */
    public const CANCELLATIONS = ['cancelled-by-trainer', 'cancelled-by-client', 'guest-cancelled'];

    public function __construct(public Booking $booking, public string $kind)
    {
        $this->afterCommit();
    }

    /** The cancellations have their own switch ("Cancellazioni"). */
    protected function pushCategory(): PushCategory
    {
        return in_array($this->kind, self::CANCELLATIONS, true) ? PushCategory::Cancellations : PushCategory::Bookings;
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
        $trainer = $booking->trainerProfile->user->name;
        $client = $booking->client?->publicName() ?? 'Il cliente';
        $when = BookingMailData::day($booking).' alle '.BookingMailData::hour($booking);
        $profile = route('trainers.show', $booking->trainerProfile->slug);
        $calendar = route('trainer.calendar');
        $bookings = route('client.bookings');
        $byTrainer = $this->kind === 'cancelled-by-trainer'
            || ($this->kind === 'guest-cancelled' && $booking->cancelled_by === BookingActor::Trainer);

        [$title, $body, $url] = match (true) {
            $byTrainer => ["{$trainer} ha annullato la seduta", "{$when}. Prenota un altro orario.", $profile],
            // The booker called it off: the friends who had joined.
            $this->kind === 'guest-cancelled' => [($booking->client->first_name ?? 'Il tuo amico').' ha annullato la seduta', "{$when} con {$trainer}", $profile],
            $this->kind === 'cancelled-by-client' => ["{$client} ha annullato la seduta", "{$when}. L’orario torna libero.", $calendar],
            $this->kind === 'proposed' => ["{$trainer} ti propone un nuovo orario", $this->proposedWhen().'Accetta o rifiuta.', $bookings],
            $this->kind === 'trainer-proposed' => ["{$trainer} ti propone una seduta", "{$when}. Accetta o rifiuta.", $bookings],
            $this->kind === 'accepted' => ["{$client} ha accettato il nuovo orario", $when, $calendar],
            $this->kind === 'proposal-accepted' => ["{$client} ha accettato la seduta", $when, $calendar],
            $this->kind === 'proposal-declined' => ["{$client} ha rifiutato la seduta", $when, $calendar],
            default => ["{$client} ha rifiutato il nuovo orario", $when, $calendar],
        };

        return $this->pushMessage($title, $body, $url, "booking-{$booking->id}");
    }

    /** "gio 29 ott alle 18:30. ": the time the trainer proposes. */
    private function proposedWhen(): string
    {
        $proposal = $this->booking->proposal();

        return $proposal === null ? '' : BookingMailData::when($proposal['start']).'. ';
    }
}
