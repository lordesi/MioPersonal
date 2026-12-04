<?php

namespace App\Support\Admin;

use App\Enums\BookingStatus;
use App\Enums\UserRole;
use App\Models\Booking;
use App\Models\TrainerProfile;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder as EloquentBuilder;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;

/**
 * The events of the marketplace, by name, for the team's numbers. They are
 * not a table of their own: each one is already written on the server, at
 * the moment it happens, in the table that owns it, and is read from there
 * (one source of truth, nothing copied):
 *
 * - user_registered: `users.created_at` (not the team);
 * - trainer_registered: `trainer_profiles.created_at` (the profile, also of a client who becomes a trainer);
 * - trainer_profile_viewed: `trainer_profile_views` (App\Support\Stats, per profile and Rome day, not the owner, the team or bots);
 * - trainer_search_performed: `search_logs` with kind "trainer" (App\Support\Stats);
 * - booking_requested, booking_confirmed, booking_cancelled: `booking_events` (Booking::record(), by the booking actions);
 * - booking_completed: a confirmed session whose end has passed and that the trainer didn't mark "Saltata": nobody does it, time does, so it is read from `bookings.ends_at`.
 *
 * Deleted accounts and profiles take their rows with them (privacy), so the
 * past numbers can go down a little.
 */
final class PlatformEvents
{
    public const USER_REGISTERED = 'user_registered';

    public const TRAINER_REGISTERED = 'trainer_registered';

    public const TRAINER_PROFILE_VIEWED = 'trainer_profile_viewed';

    public const TRAINER_SEARCH_PERFORMED = 'trainer_search_performed';

    public const BOOKING_REQUESTED = 'booking_requested';

    public const BOOKING_CONFIRMED = 'booking_confirmed';

    public const BOOKING_CANCELLED = 'booking_cancelled';

    public const BOOKING_COMPLETED = 'booking_completed';

    /**
     * Name => what it is, for the pages.
     *
     * @return array<string, string>
     */
    public static function catalog(): array
    {
        return [
            self::USER_REGISTERED => 'Nuovi iscritti',
            self::TRAINER_REGISTERED => 'Nuovi profili trainer',
            self::TRAINER_PROFILE_VIEWED => 'Visualizzazioni dei profili trainer',
            self::TRAINER_SEARCH_PERFORMED => 'Ricerche di trainer',
            self::BOOKING_REQUESTED => 'Richieste di prenotazione',
            self::BOOKING_CONFIRMED => 'Prenotazioni confermate',
            self::BOOKING_CANCELLED => 'Prenotazioni annullate',
            self::BOOKING_COMPLETED => 'Sedute svolte',
        ];
    }

    /** How many times the event happened in the period. */
    public static function count(string $event, Period $period): int
    {
        return match ($event) {
            self::TRAINER_PROFILE_VIEWED => (int) self::viewDays($period)->sum('views'),
            default => self::timed($event, $period)->count(),
        };
    }

    /**
     * Every event of the catalog in the period.
     *
     * @return array<string, int>
     */
    public static function counts(Period $period): array
    {
        $counts = [];

        foreach (array_keys(self::catalog()) as $event) {
            $counts[$event] = self::count($event, $period);
        }

        return $counts;
    }

    /**
     * The event bucket by bucket (Period::buckets()), the empty ones as 0.
     *
     * @return array<string, int>
     */
    public static function series(string $event, Period $period): array
    {
        $series = array_fill_keys($period->buckets(), 0);

        if ($event === self::TRAINER_PROFILE_VIEWED) {
            foreach (self::viewDays($period)->groupBy('day')->selectRaw('day, sum(views) as total')->get() as $row) {
                $key = $period->bucketOf((string) $row->day);
                $series[$key] = ($series[$key] ?? 0) + (int) $row->total;
            }

            return $series;
        }

        foreach (self::timed($event, $period)->pluck(self::column($event)) as $moment) {
            $key = $period->bucketOf($moment);
            $series[$key] = ($series[$key] ?? 0) + 1;
        }

        return $series;
    }

    /**
     * The rows of the event in the period, by the moment it happened.
     *
     * @return Builder|EloquentBuilder<User>|EloquentBuilder<TrainerProfile>|EloquentBuilder<Booking>
     */
    public static function timed(string $event, Period $period): Builder|EloquentBuilder
    {
        return match ($event) {
            self::USER_REGISTERED => self::registered($period),
            self::TRAINER_REGISTERED => TrainerProfile::query()->whereBetween('created_at', $period->between()),
            self::TRAINER_SEARCH_PERFORMED => self::searches($period),
            self::BOOKING_REQUESTED => self::bookingEvents('requested', $period),
            self::BOOKING_CONFIRMED => self::bookingEvents('confirmed', $period),
            self::BOOKING_CANCELLED => self::bookingEvents('cancelled', $period),
            self::BOOKING_COMPLETED => self::completedIn($period),
            default => throw new \InvalidArgumentException("Unknown event {$event}"),
        };
    }

    /**
     * user_registered: the users (not the team) signed up in the period.
     *
     * @return EloquentBuilder<User>
     */
    public static function registered(Period $period): EloquentBuilder
    {
        return User::query()->where('role', '!=', UserRole::Admin)->whereBetween('created_at', $period->between());
    }

    /** trainer_search_performed: the searches of trainers in the period. */
    public static function searches(Period $period): Builder
    {
        return DB::table('search_logs')->where('kind', 'trainer')->whereBetween('created_at', $period->between());
    }

    /**
     * booking_completed: the sessions that ended in the period; only the ones
     * already over, never the end of today still to come.
     *
     * @return EloquentBuilder<Booking>
     */
    public static function completedIn(Period $period): EloquentBuilder
    {
        [$from, $to] = $period->between();

        return self::completed()->whereBetween('ends_at', [$from, min($to, CarbonImmutable::now())]);
    }

    private static function bookingEvents(string $type, Period $period): Builder
    {
        return DB::table('booking_events')->where('type', $type)->whereBetween('created_at', $period->between());
    }

    /**
     * Confirmed sessions not marked "Saltata": completed once `ends_at` has passed.
     *
     * @return EloquentBuilder<Booking>
     */
    public static function completed(): EloquentBuilder
    {
        return Booking::query()
            ->where('status', BookingStatus::Confirmed)
            ->whereNull('no_show_at')
            ->where('ends_at', '<=', now());
    }

    private static function column(string $event): string
    {
        return $event === self::BOOKING_COMPLETED ? 'ends_at' : 'created_at';
    }

    private static function viewDays(Period $period): Builder
    {
        return DB::table('trainer_profile_views')
            ->whereBetween('day', [$period->from->toDateString(), $period->to->toDateString()]);
    }
}
