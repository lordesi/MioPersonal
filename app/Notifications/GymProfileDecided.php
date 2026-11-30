<?php

namespace App\Notifications;

use App\Enums\TrainerReviewDecision;
use App\Models\GymProfileReview;
use App\Models\User;
use App\Notifications\Concerns\SendsPush;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Notification;
use NotificationChannels\WebPush\WebPushMessage;

/**
 * After the team's decision in "Admin · Verifica · Palestre": approved, changes
 * requested or rejected. The bell and the push, always (no switch), no email:
 * the list of changes is in the registration page, the team's message in the gym area.
 * Queued, and sent only once the decision is saved (afterCommit).
 */
class GymProfileDecided extends Notification implements ShouldQueue
{
    use Queueable, SendsPush;

    public function __construct(
        public GymProfileReview $review,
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
                'La tua palestra è online',
                'Ora compare nella ricerca di MioPersonal e i clienti possono trovarla.',
                $this->profileUrl,
            ],
            TrainerReviewDecision::Changes => [
                'Manca poco: sistema il profilo della palestra',
                'Prima di pubblicarlo ci servono alcune modifiche. Trovi l’elenco nel profilo della palestra.',
                route('gym.register'),
            ],
            default => [
                'Il profilo della palestra non è stato approvato',
                'Lo abbiamo controllato e non rispetta i nostri requisiti. Trovi il motivo nella tua area palestra.',
                route('gym.dashboard'),
            ],
        };

        return $this->pushMessage($title, $body, $url, "gym-review-{$this->review->id}");
    }
}
