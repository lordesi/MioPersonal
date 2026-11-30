<?php

namespace App\Actions\Bookings;

use App\Enums\BookingStatus;
use App\Models\Booking;
use App\Notifications\SessionReminder;
use Carbon\CarbonImmutable;

/**
 * The reminders of the confirmed sessions (bookings:remind, every 5 minutes):
 * from 2 hours before, to the client and the friends who joined.
 *
 * Each booking is marked when its reminder is handled, so it goes out once.
 * A session confirmed inside the window (e.g. booked an hour before) is marked
 * without a reminder: the confirmation just arrived.
 * Moving the session to another time clears the mark (Booking::booted()).
 */
class SendSessionReminders
{
    /** @return int how many reminders were sent */
    public function handle(): int
    {
        $now = CarbonImmutable::now();
        $sent = 0;

        Booking::query()
            ->where('status', BookingStatus::Confirmed)
            ->whereNull('reminded_soon_at')
            ->where('starts_at', '>', $now)
            ->where('starts_at', '<=', $now->addHours(SessionReminder::HOURS))
            ->with(['client', 'trainerProfile.user'])
            ->chunkById(100, function ($bookings) use (&$sent) {
                foreach ($bookings as $booking) {
                    $booking->forceFill(['reminded_soon_at' => now()])->save();

                    // Confirmed after the reminder time: the confirmation is the reminder.
                    if ($booking->confirmed_at !== null && $booking->confirmed_at->gt($booking->starts_at->subHours(SessionReminder::HOURS))) {
                        continue;
                    }

                    $booking->client?->notify(new SessionReminder($booking));
                    // "Invita un amico": the friends who joined get it too.
                    $booking->notifyGuests(new SessionReminder($booking));

                    $sent++;
                }
            });

        return $sent;
    }
}
