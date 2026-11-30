<?php

namespace App\Notifications;

use App\Enums\UserRole;
use App\Models\User;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/**
 * "Benvenuto su MioPersonal": the email once the address is confirmed (or at
 * once with Google, which confirms it). With the emails to confirm the address
 * (also a new one, ConfirmNewEmail) and to reset the password, the only emails
 * the site sends.
 */
class Welcome extends Notification implements ShouldQueue
{
    use Queueable;

    /**
     * @return list<string>
     */
    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    /** resources/views/mail/auth/welcome. */
    public function toMail(User $notifiable): MailMessage
    {
        [$intro, $button, $url] = match ($notifiable->role) {
            UserRole::Trainer => [
                'Il tuo account è attivo. Appena il nostro team approva il tuo profilo compari nella ricerca di MioPersonal e i clienti possono prenotarti: ti avvisiamo con una notifica.',
                'Vai alla tua area',
                route('trainer.today'),
            ],
            UserRole::Gym => [
                'Il tuo account è attivo. Appena il nostro team approva il profilo della palestra compare nella ricerca di MioPersonal: ti avvisiamo con una notifica.',
                'Vai alla tua area',
                route('gym.dashboard'),
            ],
            default => [
                'Il tuo account è attivo. Cerca il personal trainer giusto per te, nella tua città o online, e prenota la prima seduta in pochi clic.',
                'Cerca un trainer',
                route('trainers.search'),
            ],
        };

        return (new MailMessage)
            ->subject('Benvenuto su MioPersonal')
            ->view(['mail.auth.welcome', 'mail.auth.welcome-text'], [
                'name' => $notifiable->first_name,
                'intro' => $intro,
                'button' => $button,
                'url' => $url,
            ]);
    }
}
