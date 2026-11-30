<?php

namespace App\Actions\GroupSessions;

use App\Enums\GroupSessionStatus;
use App\Enums\RegistrationStatus;
use App\Models\GroupSessionRegistration;
use App\Notifications\GroupSessionReminder;
use App\Notifications\SessionReminder;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;

/**
 * The reminders of the events, with the ones of the sessions
 * (bookings:remind): 2 hours before, to each client with a place. Each place
 * is marked once handled; a place taken inside the window gets no reminder
 * (the confirmation just arrived).
 */
class SendGroupSessionReminders
{
    /** @return int how many reminders were sent */
    public function handle(): int
    {
        $now = CarbonImmutable::now();
        $sent = 0;

        GroupSessionRegistration::query()
            ->where('status', RegistrationStatus::Registered)
            ->whereNull('reminded_soon_at')
            ->whereHas('groupSession', fn (Builder $session) => $session
                ->where('status', GroupSessionStatus::Published)
                ->whereNull('hidden_at')
                ->where('starts_at', '>', $now)
                ->where('starts_at', '<=', $now->addHours(SessionReminder::HOURS)))
            ->with(['groupSession.gymProfile', 'groupSession.city', 'user'])
            ->chunkById(100, function ($registrations) use (&$sent) {
                foreach ($registrations as $registration) {
                    // When the place was taken (or taken again): updated_at before this mark.
                    $takenAt = $registration->updated_at;
                    $registration->timestamps = false;
                    $registration->forceFill(['reminded_soon_at' => now()])->save();

                    // Taken after the reminder time: the confirmation is the reminder.
                    if ($takenAt !== null && $takenAt->gt($registration->groupSession->starts_at->subHours(SessionReminder::HOURS))) {
                        continue;
                    }

                    $registration->user->notify(new GroupSessionReminder($registration->groupSession));
                    $sent++;
                }
            });

        return $sent;
    }
}
