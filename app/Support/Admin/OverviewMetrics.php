<?php

namespace App\Support\Admin;

use App\Enums\BookingStatus;
use App\Enums\UserRole;
use App\Models\Booking;
use App\Models\TrainerProfile;
use App\Models\User;
use Illuminate\Support\Facades\DB;

/**
 * The numbers of "Panoramica" for a period (Period), each with the same
 * number of days just before, and the charts of the growth. All from the
 * tables of the app (PlatformEvents): nothing estimated.
 */
final class OverviewMetrics
{
    public function __construct(private readonly Period $period) {}

    /**
     * @return array{period: array<string, mixed>, kpis: list<array<string, mixed>>, charts: array<string, list<array{bucket: string, value: int}>>}
     */
    public function all(): array
    {
        return [
            'period' => $this->period->toArray(),
            'kpis' => $this->kpis(),
            'charts' => $this->charts(),
        ];
    }

    /**
     * The tiles: value in the period and in the one before (null: no comparison).
     *
     * @return list<array{key: string, label: string, value: int|float|null, previous: int|float|null, format: string, hint: string}>
     */
    public function kpis(): array
    {
        $current = $this->period;
        $previous = $this->period->previous();
        $both = fn (callable $value) => [$value($current), $value($previous)];

        $tile = fn (string $key, string $label, array $values, string $hint, string $format = 'number') => [
            'key' => $key,
            'label' => $label,
            'value' => $values[0],
            'previous' => $values[1],
            'format' => $format,
            'hint' => $hint,
        ];

        return [
            $tile('users', 'Utenti registrati', $both(fn (Period $period) => self::registeredUsersAt($period)), 'Iscritti alla fine del periodo (clienti, trainer, palestre)'),
            $tile('newUsers', 'Nuovi utenti', $both(fn (Period $period) => PlatformEvents::count(PlatformEvents::USER_REGISTERED, $period)), 'Iscritti nel periodo'),
            $tile('activeTrainers', 'Trainer attivi', $both(fn (Period $period) => self::activeTrainers($period)), 'Trainer che hanno usato MioPersonal nel periodo'),
            $tile('bookings', 'Prenotazioni totali', $both(fn (Period $period) => Booking::query()->whereBetween('created_at', $period->between())->count()), 'Richieste dei clienti e sedute aggiunte dai trainer, create nel periodo'),
            $tile('completed', 'Prenotazioni completate', $both(fn (Period $period) => PlatformEvents::count(PlatformEvents::BOOKING_COMPLETED, $period)), 'Sedute confermate finite nel periodo, senza le assenze'),
            $tile('gmv', 'GMV', $both(fn (Period $period) => self::gmv($period)), 'Valore delle sedute completate, ai prezzi dei trainer', 'cents'),
            // Nothing is paid through the site: 0 is the real number, not a missing one (FinancialMetrics).
            $tile('revenue', 'Ricavi piattaforma', [0, 0], 'Nessun pagamento passa da MioPersonal: nessuna commissione', 'cents'),
            $tile('cancellationRate', 'Tasso di cancellazione', $both(fn (Period $period) => self::cancellationRate($period)), 'Delle sedute confermate previste nel periodo, quante sono state annullate', 'percent'),
        ];
    }

    /**
     * Bucket by bucket: sign-ups, bookings, GMV, new trainers and all the trainers.
     *
     * @return array<string, list<array{bucket: string, value: int}>>
     */
    public function charts(): array
    {
        $gmv = array_fill_keys($this->period->buckets(), 0);

        foreach (PlatformEvents::completedIn($this->period)->get(['ends_at', 'price_cents']) as $booking) {
            $key = $this->period->bucketOf($booking->ends_at);
            $gmv[$key] = ($gmv[$key] ?? 0) + $booking->price_cents;
        }

        $bookings = array_fill_keys($this->period->buckets(), 0);

        foreach (Booking::query()->whereBetween('created_at', $this->period->between())->pluck('created_at') as $moment) {
            $key = $this->period->bucketOf($moment);
            $bookings[$key] = ($bookings[$key] ?? 0) + 1;
        }

        $newTrainers = PlatformEvents::series(PlatformEvents::TRAINER_REGISTERED, $this->period);

        // "Crescita dei trainer": the profiles that existed bucket by bucket.
        $running = TrainerProfile::query()->where('created_at', '<', $this->period->from->utc())->count();
        $trainers = [];

        foreach ($newTrainers as $bucket => $count) {
            $running += $count;
            $trainers[$bucket] = $running;
        }

        return [
            'signups' => self::points(PlatformEvents::series(PlatformEvents::USER_REGISTERED, $this->period)),
            'bookings' => self::points($bookings),
            'completed' => self::points(PlatformEvents::series(PlatformEvents::BOOKING_COMPLETED, $this->period)),
            'gmv' => self::points($gmv),
            'newTrainers' => self::points($newTrainers),
            'trainers' => self::points($trainers),
        ];
    }

    /** Users (not the team) signed up by the end of the period. */
    public static function registeredUsersAt(Period $period): int
    {
        return User::query()->where('role', '!=', UserRole::Admin)->where('created_at', '<=', $period->to->utc())->count();
    }

    /** Different trainers active on at least one day of the period (TrackLastActivity, App\Support\Stats). */
    public static function activeTrainers(Period $period): int
    {
        return DB::table('user_activity_days')
            ->where('role', UserRole::Trainer->value)
            ->whereBetween('day', [$period->from->toDateString(), $period->to->toDateString()])
            ->distinct()
            ->count('user_id');
    }

    /** The value of the sessions completed in the period, in cents. */
    public static function gmv(Period $period): int
    {
        return (int) PlatformEvents::completedIn($period)->sum('price_cents');
    }

    /**
     * Of the sessions confirmed (even if cancelled later) that were due to
     * start in the period, the share cancelled; null with none.
     */
    public static function cancellationRate(Period $period): ?float
    {
        $due = Booking::query()->whereNotNull('confirmed_at')->whereBetween('starts_at', $period->between());
        $total = (clone $due)->count();

        return $total === 0 ? null : round((clone $due)->where('status', BookingStatus::Cancelled)->count() / $total, 3);
    }

    /**
     * @param  array<string, int>  $series
     * @return list<array{bucket: string, value: int}>
     */
    private static function points(array $series): array
    {
        return array_map(fn (string $bucket, int $value) => ['bucket' => $bucket, 'value' => $value], array_keys($series), array_values($series));
    }
}
