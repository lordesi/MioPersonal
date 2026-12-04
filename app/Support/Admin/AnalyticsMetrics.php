<?php

namespace App\Support\Admin;

use App\Enums\BookingActor;
use App\Enums\BookingStatus;
use App\Enums\UserRole;
use App\Models\Booking;
use App\Models\City;
use App\Models\TrainerProfile;
use App\Models\User;
use App\Support\Stats;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * "Analisi" for a period (Period): acquisition, from profile to booking,
 * the booking funnel, repeat bookings, retention, the trainers and where the
 * demand is. From the tables of the app and the events (PlatformEvents).
 * The deeper 30-day report with the visits and the cohorts is "Statistiche"
 * (App\Support\AdminStats).
 */
final class AnalyticsMetrics
{
    private const TOP = 10;

    /** "Performance dei trainer": the first ones by sessions done. */
    private const TOP_TRAINERS = 20;

    public function __construct(private readonly Period $period) {}

    /**
     * @return array<string, mixed>
     */
    public function all(): array
    {
        return [
            'period' => $this->period->toArray(),
            'events' => $this->events(),
            'acquisition' => $this->acquisition(),
            'conversion' => $this->conversion(),
            'funnel' => $this->funnel(),
            'repeat' => $this->repeat(),
            'retention' => $this->retention(),
            'trainers' => $this->trainers(),
            'geography' => $this->geography(),
        ];
    }

    /**
     * The events of the period and of the one before.
     *
     * @return list<array{event: string, label: string, count: int, previous: int}>
     */
    public function events(): array
    {
        $now = PlatformEvents::counts($this->period);
        $before = PlatformEvents::counts($this->period->previous());

        return array_map(fn (string $event, string $label) => [
            'event' => $event,
            'label' => $label,
            'count' => $now[$event],
            'previous' => $before[$event],
        ], array_keys(PlatformEvents::catalog()), PlatformEvents::catalog());
    }

    /**
     * Who signed up, by kind and by the channel they came from (users.acquisition).
     *
     * @return array{byRole: list<array{source: string, count: int}>, bySource: list<array{source: string, count: int}>, byCampaign: list<array{source: string, count: int}>, series: list<array{bucket: string, value: int}>}
     */
    public function acquisition(): array
    {
        $users = PlatformEvents::registered($this->period)->get(['role', 'acquisition']);
        $roles = [UserRole::Client->value => 'Clienti', UserRole::Trainer->value => 'Trainer', UserRole::Gym->value => 'Palestre'];

        $series = PlatformEvents::series(PlatformEvents::USER_REGISTERED, $this->period);

        return [
            'byRole' => self::top($users->countBy(fn (User $user) => $roles[$user->role->value] ?? $user->role->value)),
            'bySource' => self::top($users->countBy(fn (User $user) => $user->acquisition['source'] ?? 'sconosciuto')),
            'byCampaign' => self::top($users
                ->map(fn (User $user) => $user->acquisition['campaign'] ?? null)
                ->filter(fn (?string $campaign) => $campaign !== null && $campaign !== '')
                ->countBy()),
            'series' => array_map(fn (string $bucket, int $value) => ['bucket' => $bucket, 'value' => $value], array_keys($series), array_values($series)),
        ];
    }

    /**
     * From profile to booking: different people who opened a trainer profile,
     * and the clients who sent a request in the same period. The people are
     * counted only from the day `trainer_profile_visitors` was switched on
     * (`trackedSince`): before, the rate would compare whole requests with a
     * part of the visitors, so `partial` says to read it with care.
     *
     * @return array{profileViews: int, uniqueVisitors: int, requesters: int, rate: float|null, trackedSince: string|null, partial: bool}
     */
    public function conversion(): array
    {
        $visitors = Stats::uniqueVisitors('trainer_profile_visitors', null, $this->period->from->toDateString(), $this->period->to->toDateString());
        $requesters = $this->clientRequests()->distinct()->count('client_id');
        $since = DB::table('trainer_profile_visitors')->min('day');
        $since = $since === null ? null : (string) $since;

        return [
            'profileViews' => PlatformEvents::count(PlatformEvents::TRAINER_PROFILE_VIEWED, $this->period),
            'uniqueVisitors' => $visitors,
            'requesters' => $requesters,
            'rate' => $visitors === 0 ? null : round($requesters / $visitors, 3),
            'trackedSince' => $since,
            'partial' => $since === null || $since > $this->period->from->toDateString(),
        ];
    }

    /**
     * From the search to the session done. The requests are followed: of the
     * ones sent by clients in the period, how many were confirmed and done
     * (so far: a session still to come is not done yet).
     *
     * @return list<array{key: string, label: string, count: int}>
     */
    public function funnel(): array
    {
        $requests = $this->clientRequests();
        $confirmed = (clone $requests)->whereNotNull('confirmed_at');

        return [
            ['key' => 'searches', 'label' => 'Ricerche di trainer', 'count' => PlatformEvents::count(PlatformEvents::TRAINER_SEARCH_PERFORMED, $this->period)],
            ['key' => 'visitors', 'label' => 'Persone sui profili trainer', 'count' => Stats::uniqueVisitors('trainer_profile_visitors', null, $this->period->from->toDateString(), $this->period->to->toDateString())],
            ['key' => 'requests', 'label' => 'Richieste di prenotazione', 'count' => (clone $requests)->count()],
            ['key' => 'confirmed', 'label' => 'Confermate dal trainer', 'count' => (clone $confirmed)->count()],
            ['key' => 'completed', 'label' => 'Sedute svolte', 'count' => (clone $confirmed)->where('status', BookingStatus::Confirmed)->whereNull('no_show_at')->where('ends_at', '<=', now())->count()],
        ];
    }

    /**
     * Repeat Booking Rate: of the clients with a session done in the period,
     * how many have at least two done in all (up to the end of the period).
     *
     * @return array{clients: int, repeat: int, rate: float|null}
     */
    public function repeat(): array
    {
        $clients = PlatformEvents::completedIn($this->period)
            ->whereNotNull('client_id')
            ->distinct()
            ->pluck('client_id');

        if ($clients->isEmpty()) {
            return ['clients' => 0, 'repeat' => 0, 'rate' => null];
        }

        $repeat = DB::query()->fromSub(
            PlatformEvents::completed()
                ->where('ends_at', '<=', $this->period->to->utc())
                ->whereIn('client_id', $clients)
                ->groupBy('client_id')
                ->havingRaw('count(*) >= 2')
                ->select('client_id'),
            'repeat_clients',
        )->count();

        return ['clients' => $clients->count(), 'repeat' => $repeat, 'rate' => round($repeat / $clients->count(), 3)];
    }

    /**
     * Who comes back: of the clients and trainers active in the period before,
     * how many were active again in this one; and of the clients with a
     * session done in the period before, how many booked again in this one.
     *
     * @return array{clients: array{base: int, back: int, rate: float|null}, trainers: array{base: int, back: int, rate: float|null}, rebooking: array{base: int, back: int, rate: float|null}}
     */
    public function retention(): array
    {
        $previous = $this->period->previous();
        $rate = fn (Collection $base, int $back) => ['base' => $base->count(), 'back' => $back, 'rate' => $base->isEmpty() ? null : round($back / $base->count(), 3)];

        $active = function (string $role, Period $period, ?Collection $among = null): Collection {
            return DB::table('user_activity_days')
                ->where('role', $role)
                ->whereBetween('day', [$period->from->toDateString(), $period->to->toDateString()])
                ->when($among !== null, fn ($query) => $query->whereIn('user_id', $among))
                ->distinct()
                ->pluck('user_id');
        };

        $result = [];

        foreach (['clients' => UserRole::Client->value, 'trainers' => UserRole::Trainer->value] as $key => $role) {
            $base = $active($role, $previous);
            $result[$key] = $rate($base, $base->isEmpty() ? 0 : $active($role, $this->period, $base)->count());
        }

        $done = PlatformEvents::completedIn($previous)->whereNotNull('client_id')->distinct()->pluck('client_id');
        $booked = $done->isEmpty() ? 0 : Booking::query()
            ->whereIn('client_id', $done)
            ->whereBetween('created_at', $this->period->between())
            ->distinct()
            ->count('client_id');
        $result['rebooking'] = $rate($done, $booked);

        return $result;
    }

    /**
     * "Performance dei trainer": the ones with requests or sessions in the
     * period, the most sessions done first.
     *
     * @return list<array<string, mixed>>
     */
    public function trainers(): array
    {
        $between = $this->period->between();

        $requests = Booking::query()->whereBetween('created_at', $between)
            ->selectRaw('trainer_profile_id, count(*) as requests, sum(case when confirmed_at is not null then 1 else 0 end) as confirmed, sum(case when status in (?, ?) then 1 else 0 end) as refused', [BookingStatus::Declined->value, BookingStatus::Expired->value])
            ->groupBy('trainer_profile_id')
            ->toBase()
            ->get()
            ->keyBy('trainer_profile_id');

        $done = PlatformEvents::completedIn($this->period)
            ->selectRaw('trainer_profile_id, count(*) as sessions, sum(price_cents) as gmv')
            ->groupBy('trainer_profile_id')
            ->toBase()
            ->get()
            ->keyBy('trainer_profile_id');

        $ids = $requests->keys()->merge($done->keys())->unique()->values();

        if ($ids->isEmpty()) {
            return [];
        }

        $visitors = Stats::uniqueVisitorsByProfile('trainer_profile_visitors', $this->period->from->toDateString(), $this->period->to->toDateString(), $ids->all());
        $profiles = TrainerProfile::query()->whereKey($ids)->with(['user', 'city:id,name'])->get()->keyBy('id');

        return array_values($ids
            ->map(function (int|string $id) use ($requests, $done, $visitors, $profiles) {
                /** @var TrainerProfile|null $profile */
                $profile = $profiles->get($id);
                $request = $requests->get($id);
                $session = $done->get($id);
                $answered = (int) ($request->confirmed ?? 0) + (int) ($request->refused ?? 0);
                $views = (int) ($visitors[$id] ?? 0);

                return [
                    'id' => (int) $id,
                    'name' => $profile->user->name ?? 'Profilo eliminato',
                    'city' => $profile?->city?->name,
                    'visitors' => $views,
                    'requests' => (int) ($request->requests ?? 0),
                    'confirmed' => (int) ($request->confirmed ?? 0),
                    'acceptanceRate' => $answered === 0 ? null : round((int) ($request->confirmed ?? 0) / $answered, 3),
                    'conversion' => $views === 0 ? null : round((int) ($request->requests ?? 0) / $views, 3),
                    'sessions' => (int) ($session->sessions ?? 0),
                    'gmvCents' => (int) ($session->gmv ?? 0),
                    'rating' => $profile?->rating(),
                    'ratingCount' => $profile->rating_count ?? 0,
                    'responseMinutes' => $profile?->response_minutes,
                ];
            })
            ->sortBy([['sessions', 'desc'], ['requests', 'desc']])
            ->take(self::TOP_TRAINERS)
            ->all());
    }

    /**
     * Where the demand is, by city: the searches (and the ones with no
     * results), the requests and the sessions done with the trainers of the
     * city, and how many trainers clients find there today.
     *
     * @return list<array{city: string, searches: int, emptySearches: int, requests: int, sessions: int, trainers: int}>
     */
    public function geography(): array
    {
        $searches = PlatformEvents::searches($this->period)
            ->whereNotNull('city_id')
            ->selectRaw('city_id, count(*) as total, sum(case when results = 0 then 1 else 0 end) as empty')
            ->groupBy('city_id')
            ->get()
            ->keyBy('city_id');

        $byTrainerCity = fn ($query) => $query
            ->join('trainer_profiles', 'trainer_profiles.id', '=', 'bookings.trainer_profile_id')
            ->whereNotNull('trainer_profiles.city_id')
            ->groupBy('trainer_profiles.city_id')
            ->selectRaw('trainer_profiles.city_id, count(*) as total')
            ->toBase()
            ->pluck('total', 'city_id');

        $requests = $byTrainerCity(Booking::query()->whereBetween('bookings.created_at', $this->period->between()));
        $sessions = $byTrainerCity(Booking::query()
            ->where('bookings.status', BookingStatus::Confirmed)
            ->whereNull('bookings.no_show_at')
            ->whereBetween('bookings.ends_at', [$this->period->between()[0], min($this->period->between()[1], now())]));

        $supply = TrainerProfile::query()->published()->whereNotNull('city_id')
            ->groupBy('city_id')->selectRaw('city_id, count(*) as total')->toBase()->pluck('total', 'city_id');

        $ids = collect([...$searches->keys(), ...$requests->keys(), ...$sessions->keys()])->map(fn ($id) => (int) $id)->unique();
        $names = City::query()->whereKey($ids)->pluck('name', 'id');

        return array_values($ids
            ->map(fn (int $id) => [
                'city' => (string) ($names[$id] ?? '—'),
                'searches' => (int) ($searches[$id]->total ?? 0),
                'emptySearches' => (int) ($searches[$id]->empty ?? 0),
                'requests' => (int) ($requests[$id] ?? 0),
                'sessions' => (int) ($sessions[$id] ?? 0),
                'trainers' => (int) ($supply[$id] ?? 0),
            ])
            ->sortBy([['searches', 'desc'], ['requests', 'desc']])
            ->take(self::TOP * 2)
            ->all());
    }

    /**
     * The requests sent by clients from the site in the period (not the
     * sessions added by the trainer, nor the ones of a "sedute fisse" rule).
     *
     * @return Builder<Booking>
     */
    private function clientRequests(): Builder
    {
        return Booking::query()
            ->where('requested_by', BookingActor::Client)
            ->whereNull('booking_series_id')
            ->whereNotNull('client_id')
            ->whereBetween('created_at', $this->period->between());
    }

    /**
     * The biggest first; the rest summed as "Altri".
     *
     * @param  Collection<array-key, int>  $counts
     * @return list<array{source: string, count: int}>
     */
    private static function top(Collection $counts): array
    {
        $sorted = $counts->sortDesc();
        $rows = array_values($sorted->take(self::TOP)->map(fn (int $count, string|int $source) => ['source' => (string) $source, 'count' => $count])->all());
        $rest = (int) $sorted->skip(self::TOP)->sum();

        if ($rest > 0) {
            $rows[] = ['source' => 'Altri', 'count' => $rest];
        }

        return $rows;
    }
}
