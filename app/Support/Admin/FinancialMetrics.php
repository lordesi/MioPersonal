<?php

namespace App\Support\Admin;

use App\Enums\BookingStatus;
use App\Models\Booking;
use App\Models\ClientPackage;
use App\Models\ClientPayment;
use App\Models\TrainerProfile;

/**
 * "Finanze" for a period (Period). Today nothing is paid through MioPersonal:
 * clients pay the trainers directly (cash, transfer…). So the platform's
 * revenue, the commissions and the refunds are 0 for real, and the page says
 * why; what moves is the value of the sessions (GMV, at the trainers'
 * prices) and what the trainers write down by hand ("Pagamenti", "Pacchetti").
 * The day payments go through the site, the revenue is read from those
 * payments here, never estimated from the GMV.
 */
final class FinancialMetrics
{
    /** "I trainer che muovono più valore". */
    private const TOP_TRAINERS = 10;

    public function __construct(private readonly Period $period) {}

    /**
     * @return array<string, mixed>
     */
    public function all(): array
    {
        $previous = $this->period->previous();

        return [
            'period' => $this->period->toArray(),
            // false: no payments through the site, so no revenue, commissions or refunds.
            'paymentsOnPlatform' => false,
            'kpis' => [
                $this->tile('gmv', 'GMV (sedute completate)', OverviewMetrics::gmv($this->period), OverviewMetrics::gmv($previous), 'Valore delle sedute svolte nel periodo, ai prezzi dei trainer'),
                $this->tile('booked', 'Valore prenotato', $this->booked($this->period), $this->booked($previous), 'Valore delle prenotazioni confermate nel periodo, anche future'),
                $this->tile('cancelled', 'Valore annullato', $this->cancelled($this->period), $this->cancelled($previous), 'Valore delle sedute confermate e poi annullate nel periodo'),
                $this->tile('averageSession', 'Valore medio seduta', $this->averageSession($this->period), $this->averageSession($previous), 'GMV diviso le sedute completate'),
                $this->tile('revenue', 'Ricavi piattaforma', 0, 0, 'Nessun pagamento passa da MioPersonal'),
                $this->tile('commissions', 'Commissioni', 0, 0, 'Nessuna commissione applicata ai trainer'),
                $this->tile('refunds', 'Rimborsi', 0, 0, 'Nessun incasso, quindi nessun rimborso dalla piattaforma'),
            ],
            'offPlatform' => [
                $this->tile('payments', 'Pagamenti registrati dai trainer', $this->payments($this->period), $this->payments($previous), 'Contanti, bonifici… segnati a mano in "Clienti"'),
                $this->tile('packages', 'Pacchetti venduti', $this->packages($this->period), $this->packages($previous), 'Valore dei pacchetti comprati nel periodo'),
            ],
            'series' => $this->series(),
            'topTrainers' => $this->topTrainers(),
        ];
    }

    /**
     * @return array{key: string, label: string, value: int, previous: int, format: string, hint: string}
     */
    private function tile(string $key, string $label, int $value, int $previous, string $hint): array
    {
        return ['key' => $key, 'label' => $label, 'value' => $value, 'previous' => $previous, 'format' => 'cents', 'hint' => $hint];
    }

    private function booked(Period $period): int
    {
        return (int) Booking::query()->whereBetween('confirmed_at', $period->between())->sum('price_cents');
    }

    /** Confirmed first, then cancelled in the period. */
    private function cancelled(Period $period): int
    {
        return (int) Booking::query()
            ->where('status', BookingStatus::Cancelled)
            ->whereNotNull('confirmed_at')
            ->whereBetween('cancelled_at', $period->between())
            ->sum('price_cents');
    }

    private function averageSession(Period $period): int
    {
        $sessions = PlatformEvents::count(PlatformEvents::BOOKING_COMPLETED, $period);

        return $sessions === 0 ? 0 : intdiv(OverviewMetrics::gmv($period), $sessions);
    }

    private function payments(Period $period): int
    {
        return (int) ClientPayment::query()
            ->whereBetween('paid_on', [$period->from->toDateString(), $period->to->toDateString()])
            ->sum('amount_cents');
    }

    private function packages(Period $period): int
    {
        return (int) ClientPackage::query()->whereBetween('bought_at', $period->between())->sum('price_cents');
    }

    /**
     * GMV and the value cancelled, bucket by bucket.
     *
     * @return list<array{bucket: string, gmv: int, cancelled: int}>
     */
    private function series(): array
    {
        $gmv = array_fill_keys($this->period->buckets(), 0);
        $lost = $gmv;

        foreach (PlatformEvents::completedIn($this->period)->get(['ends_at', 'price_cents']) as $booking) {
            $gmv[$this->period->bucketOf($booking->ends_at)] += $booking->price_cents;
        }

        $cancelled = Booking::query()
            ->where('status', BookingStatus::Cancelled)
            ->whereNotNull('confirmed_at')
            ->whereBetween('cancelled_at', $this->period->between())
            ->get(['cancelled_at', 'price_cents']);

        foreach ($cancelled as $booking) {
            if ($booking->cancelled_at !== null) {
                $lost[$this->period->bucketOf($booking->cancelled_at)] += $booking->price_cents;
            }
        }

        $rows = [];

        foreach ($gmv as $bucket => $value) {
            $rows[] = ['bucket' => (string) $bucket, 'gmv' => $value, 'cancelled' => $lost[$bucket] ?? 0];
        }

        return $rows;
    }

    /**
     * The trainers with the most GMV in the period.
     *
     * @return list<array{id: int, name: string, sessions: int, gmvCents: int}>
     */
    private function topTrainers(): array
    {
        $rows = PlatformEvents::completedIn($this->period)
            ->selectRaw('trainer_profile_id, count(*) as sessions, sum(price_cents) as gmv')
            ->groupBy('trainer_profile_id')
            ->orderByDesc('gmv')
            ->limit(self::TOP_TRAINERS)
            ->toBase()
            ->get();
        $profiles = TrainerProfile::query()->whereKey($rows->pluck('trainer_profile_id'))->with('user')->get()->keyBy('id');

        return array_values($rows->map(fn (object $row) => [
            'id' => (int) $row->trainer_profile_id,
            'name' => (string) ($profiles->get($row->trainer_profile_id)->user->name ?? 'Profilo eliminato'),
            'sessions' => (int) $row->sessions,
            'gmvCents' => (int) $row->gmv,
        ])->all());
    }
}
