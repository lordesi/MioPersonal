<?php

namespace App\Notifications;

use App\Enums\PushCategory;
use App\Models\GroupSession;
use App\Models\TrainerProfile;
use App\Models\User;
use App\Models\WaitlistEntry;
use App\Notifications\Concerns\SendsPush;
use App\Support\BookingMailData;
use App\Support\TrainerSlots;
use Carbon\CarbonImmutable;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Notification;
use NotificationChannels\WebPush\WebPushMessage;

/**
 * "Si è liberato un posto": to who asked "Avvisami se si libera", for a full
 * event or for a day a trainer was full. Nothing is booked for them: the first
 * who books gets it, and the one told keeps the turn for a few hours.
 */
class WaitlistOpened extends Notification implements ShouldQueue
{
    use Queueable, SendsPush;

    /**
     * @param  string|null  $date  Y-m-d, for a trainer's day
     * @param  string|null  $time  "18:00", when the slot freed is known (a booking cancelled or moved)
     */
    public function __construct(public GroupSession|TrainerProfile $subject, public ?string $date = null, public ?string $time = null)
    {
        $this->afterCommit();
    }

    protected function pushCategory(): PushCategory
    {
        return PushCategory::Waitlist;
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
        $hold = WaitlistEntry::HOLD_HOURS;

        if ($this->subject instanceof GroupSession) {
            return $this->pushMessage(
                "Si è liberato un posto a {$this->subject->title}",
                BookingMailData::when($this->subject->starts_at).". Hai {$hold} ore per iscriverti prima degli altri.",
                route('events.show', $this->subject->slug),
                "waitlist-event-{$this->subject->id}",
            );
        }

        $day = CarbonImmutable::parse((string) $this->date, TrainerSlots::TIMEZONE)->settings(['locale' => 'it'])->isoFormat('ddd D MMM');

        return $this->pushMessage(
            "{$this->subject->user->name} ha uno slot libero",
            $day.($this->time !== null ? " alle {$this->time}" : '').". Hai {$hold} ore per prenotarlo prima degli altri.",
            route('trainers.show', ['slug' => $this->subject->slug]).'#prenota',
            "waitlist-trainer-{$this->subject->id}-{$this->date}",
        );
    }
}
