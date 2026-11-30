<?php

namespace App\Actions\Bookings;

use App\Enums\BookingStatus;
use App\Models\Booking;
use App\Notifications\TrainerDailySummary;
use App\Support\TrainerSlots;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Collection;

/**
 * "Domani hai 3 sedute" (bookings:summary, every evening at 19:00 in Rome): one
 * push to each trainer with confirmed sessions tomorrow.
 */
class SendTrainerDailySummaries
{
    /** When the summary leaves, in Rome. */
    public const AT = '19:00';

    /** @return int how many trainers were told */
    public function handle(): int
    {
        $tomorrow = CarbonImmutable::now(TrainerSlots::TIMEZONE)->addDay()->startOfDay();

        $byTrainer = Booking::query()
            ->where('status', BookingStatus::Confirmed)
            ->where('starts_at', '>=', $tomorrow->utc())
            ->where('starts_at', '<', $tomorrow->addDay()->utc())
            ->with(['client', 'trainerClient', 'trainerProfile.user'])
            ->orderBy('starts_at')
            ->get()
            ->groupBy('trainer_profile_id');

        foreach ($byTrainer as $bookings) {
            $bookings->first()?->trainerProfile->user->notify(new TrainerDailySummary(new Collection(array_values($bookings->all()))));
        }

        return $byTrainer->count();
    }
}
