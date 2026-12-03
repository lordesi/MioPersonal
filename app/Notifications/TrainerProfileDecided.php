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
                'Ora i clienti ti trovano e possono prenotarti.',
                $this->profileUrl,
            ],
            TrainerReviewDecision::Changes => [
                'Manca poco: sistema il tuo profilo',
                'Ci servono alcune modifiche: trovi l’elenco nel profilo.',
                route('trainer.register'),
            ],
            default => [
                'Profilo non approvato',
                'Non rispetta i nostri requisiti: trovi il motivo nella tua area.',
                route('trainer.today'),
            ],
        };

        return $this->pushMessage($title, $body, $url, "trainer-review-{$this->review->id}");
    }
}
