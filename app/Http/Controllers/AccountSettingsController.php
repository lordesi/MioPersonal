<?php

namespace App\Http\Controllers;

use App\Actions\Fortify\CreateNewUser;
use App\Enums\PushCategory;
use App\Http\Controllers\Concerns\BuildsAccountSettings;
use App\Http\Requests\Account\EmailChangeRequest;
use App\Http\Requests\Account\PasswordUpdateRequest;
use App\Http\Requests\Account\PersonalDataUpdateRequest;
use App\Models\Booking;
use App\Models\User;
use App\Notifications\ConfirmNewEmail;
use App\Support\EndSessions;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\URL;
use Inertia\Inertia;
use Inertia\Response;

/**
 * "Impostazioni account" of the client. The trainer page (TrainerSettingsController)
 * saves through the same actions below. "Cambia email" sends a link to the new
 * address: the email changes only when it is opened.
 * Deleting the account uses the starter kit route `profile.destroy`, which
 * asks for the password.
 */
class AccountSettingsController extends Controller
{
    use BuildsAccountSettings;

    /** Minutes the link of "Conferma la nuova email" stays valid. */
    private const EMAIL_LINK_MINUTES = 60;

    public function show(Request $request): Response
    {
        /** @var User $user */
        $user = $request->user();

        return Inertia::render('client/settings', [
            'account' => $this->accountSettings($user),
            // "Elimina account": the future bookings are cancelled with the account.
            'pendingBookingTrainers' => $user->bookings()
                ->active()
                ->where('starts_at', '>', now())
                ->with('trainerProfile.user')
                ->get()
                ->map(fn (Booking $booking) => $booking->trainerProfile->user->name)
                ->unique()
                ->values()
                ->all(),
        ]);
    }

    public function updatePersonal(PersonalDataUpdateRequest $request): RedirectResponse
    {
        /** @var User $user */
        $user = $request->user();

        $user->update([
            'first_name' => trim($request->string('first_name')),
            'last_name' => trim($request->string('last_name')),
            'phone' => CreateNewUser::italianPhone($request->string('phone')->value()),
        ]);

        return back();
    }

    /**
     * "Notifiche": the switches saved on the user (one per request: "Promemoria"
     * or a kind of push of "Cosa ricevere sul dispositivo"). The push devices
     * have their own controller.
     */
    public function updateNotifications(Request $request): RedirectResponse
    {
        /** @var User $user */
        $user = $request->user();
        $categories = array_map(
            fn (PushCategory $category) => $category->value,
            PushCategory::forRole($user->role),
        );

        $data = $request->validate([
            'reminders' => ['required_without:push', 'boolean'],
            'push' => ['required_without:reminders', 'array:'.implode(',', $categories)],
            'push.*' => ['boolean'],
        ]);

        $settings = $user->notification_settings ?? [];

        if (array_key_exists('reminders', $data)) {
            $settings['reminders'] = (bool) $data['reminders'];
        }

        foreach ($data['push'] ?? [] as $category => $enabled) {
            $settings['push'][$category] = (bool) $enabled;
        }

        // Not fillable on purpose, as the other settings saved by the app.
        $user->forceFill(['notification_settings' => $settings])->save();

        return back();
    }

    /** Users who signed up with Google set their first password here, without the current one. */
    public function updatePassword(PasswordUpdateRequest $request): RedirectResponse
    {
        /** @var User $user */
        $user = $request->user();

        $user->update(['password' => $request->string('password')->value()]);
        // Not fillable on purpose: only set here, for «Cambiata l'ultima volta il…».
        $user->forceFill(['password_changed_at' => now()])->save();
        // Whoever had a stolen session or "Ricordami" cookie is out; this device stays in.
        EndSessions::others($user, $request);

        return back();
    }

    /**
     * "Cambia email": the new address waits in `pending_email` and gets the
     * link. Asked again, it replaces the previous one (the old link stops working).
     */
    public function requestEmailChange(EmailChangeRequest $request): RedirectResponse
    {
        /** @var User $user */
        $user = $request->user();
        $email = $request->string('email')->value();

        // Not fillable on purpose: only set here.
        $user->forceFill(['pending_email' => $email])->save();

        $url = URL::temporarySignedRoute('account.email.confirm', now()->addMinutes(self::EMAIL_LINK_MINUTES), [
            'user' => $user->id,
            'hash' => sha1($email),
        ]);

        Notification::route('mail', $email)->notify(new ConfirmNewEmail($user->first_name, $url, self::EMAIL_LINK_MINUTES));

        return back();
    }

    /** "Annulla" while the new email waits: the link stops working. */
    public function cancelEmailChange(Request $request): RedirectResponse
    {
        /** @var User $user */
        $user = $request->user();

        $user->forceFill(['pending_email' => null])->save();

        return back();
    }

    /**
     * The link of "Conferma la nuova email": only for the account that asked
     * it, and only for the last address asked (the hash). The address is
     * confirmed too, since the link arrived there.
     */
    public function confirmEmailChange(Request $request, int $user, string $hash): RedirectResponse
    {
        /** @var User $current */
        $current = $request->user();
        $pending = $current->pending_email;
        $settings = route($current->role->settingsRoute()).'#email';

        abort_unless($current->id === $user, 403);

        if ($pending === null || ! hash_equals(sha1($pending), $hash)) {
            Inertia::flash('toast', ['type' => 'error', 'message' => 'Questo link non è più valido: chiedi di nuovo il cambio email.']);

            return redirect()->to($settings);
        }

        if (User::where('email', $pending)->whereKeyNot($current->id)->exists()) {
            $current->forceFill(['pending_email' => null])->save();
            Inertia::flash('toast', ['type' => 'error', 'message' => 'Questa email è già usata da un altro account.']);

            return redirect()->to($settings);
        }

        $current->forceFill([
            'email' => $pending,
            'pending_email' => null,
            'email_verified_at' => now(),
        ])->save();

        Inertia::flash('toast', ['type' => 'success', 'message' => 'Email aggiornata.']);

        return redirect()->to($settings);
    }
}
