<?php

namespace App\Notifications;

use App\Enums\TrainerReviewDecision;
use App\Models\TrainerProfileReview;
use App\Models\User;
use App\Notifications\Concerns\SendsPush;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Notification;
use NotificationChannels\WebPush\WebPushMessage;

/**
 * After the team's decision in "Admin · Verifica": approved, changes requested
 * or rejected. The bell and the push, always (no switch), no email: the list of
 * changes is in the registration page, the team's message in the trainer area.
 * Queued, and sent only once the decision is saved (afterCommit).
 */
class TrainerProfileDecided extends Notification implements ShouldQueue
{
    use Queueable, SendsPush;

    public function __construct(
        public TrainerProfileReview $review,
        public string $profileUrl,
    ) {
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
        [$title, $body, $url] = match ($this->review->decision) {
            TrainerReviewDecision::Approved => [
                'Il tuo profilo è online',
                'Ora compari nella ricerca di MioPersonal e i clienti possono prenotarti.',
                $this->profileUrl,
            ],
            TrainerReviewDecision::Changes => [
                'Manca poco: sistema il tuo profilo',
                'Prima di pubblicarlo ci servono alcune modifiche. Trovi l’elenco nel tuo profilo.',
                route('trainer.register'),
            ],
            default => [
                'Non possiamo pubblicare il tuo profilo',
                'Lo abbiamo controllato e non rispetta i nostri requisiti. Trovi il motivo nella tua area trainer.',
                route('trainer.today'),
            ],
        };

        return $this->pushMessage($title, $body, $url, "trainer-review-{$this->review->id}");
    }
}
