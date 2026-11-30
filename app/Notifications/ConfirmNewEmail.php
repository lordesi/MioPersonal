<?php

namespace App\Notifications;

use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/**
 * "Conferma la nuova email": sent to the new address of "Cambia email"
 * (AccountSettingsController). The email changes only when the link is opened.
 */
class ConfirmNewEmail extends Notification implements ShouldQueue
{
    use Queueable;

    public function __construct(
        public string $name,
        public string $url,
        public int $minutes,
    ) {}

    /**
     * @return list<string>
     */
    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    /** resources/views/mail/auth/confirm-email. */
    public function toMail(object $notifiable): MailMessage
    {
        return (new MailMessage)
            ->subject('Conferma la nuova email')
            ->view(['mail.auth.confirm-email', 'mail.auth.confirm-email-text'], [
                'name' => $this->name,
                'url' => $this->url,
                'validity' => "{$this->minutes} minuti",
            ]);
    }
}
