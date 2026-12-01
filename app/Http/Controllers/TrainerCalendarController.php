<?php

namespace App\Http\Controllers;

use App\Enums\BookingActor;
use App\Enums\BookingStatus;
use App\Enums\PlaceType;
use App\Http\Controllers\Concerns\BuildsTrainerArea;
use App\Models\Booking;
use App\Models\ClientPackage;
use App\Models\Service;
use App\Models\TrainerClient;
use App\Models\TrainerPlace;
use App\Models\TrainerProfile;
use App\Models\User;
use App\Support\BookingLabels;
use App\Support\ClientBookingData;
use App\Support\OpenPackages;
use App\Support\TrainerPastSessions;
use App\Support\TrainerSessions;
use Carbon\CarbonImmutable;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

/**
 * "Calendario" of the trainer: a day, a week or a month of sessions, confirmed
 * and waiting for an answer. The URL says what to show, e.g.
 * ?vista=mese&giorno=2026-11-01, and only that period is loaded: the day
 * comes with its week (the strip of the 7 days), the month with its whole
 * weeks (the "La settimana" panel of a day at the edge of the month).
 *
 * The arrows go from 12 months before to 12 months after the current one:
 * the limits are computed from today, so they move by themselves every month.
 */
class TrainerCalendarController extends Controller
{
    use BuildsTrainerArea;

    /** How many months before and after the current one can be shown. */
    public const MONTHS_AROUND = 12;

    public function __invoke(Request $request): Response
    {
        /** @var User $trainer */
        $trainer = $request->user();
        $profile = $trainer->trainerProfile;

        $today = $this->romeNow()->startOfDay();
        $minDate = $today->startOfMonth()->subMonths(self::MONTHS_AROUND);
        $maxDate = $today->startOfMonth()->addMonths(self::MONTHS_AROUND)->endOfMonth()->startOfDay();

        $view = match ($request->query('vista')) {
            'mese' => 'month',
            'settimana' => 'week',
            default => 'day',
        };
        // A day outside the limits shows the first or the last one.
        $focus = $this->focus($request->query('giorno'), $today)->max($minDate)->min($maxDate);

        $from = ($view === 'month' ? $focus->startOfMonth() : $focus)->startOfWeek(CarbonInterface::MONDAY);
        $to = $view === 'month'
            // The Monday after the week of the last day of the month.
            ? $focus->endOfMonth()->startOfWeek(CarbonInterface::MONDAY)->addWeek()
            : $from->addWeek();

        // The personal links open the public profile: only once it can be booked.
        $published = $profile !== null && TrainerProfile::query()->published()->whereKey($profile->id)->exists();

        return Inertia::render('trainer/calendar', [
            'trainerArea' => $this->trainerArea(),
            'view' => $view,
            'focus' => $focus->toDateString(),
            'minDate' => $minDate->toDateString(),
            'maxDate' => $maxDate->toDateString(),
            // No profile yet (registration not sent): nothing to show.
            'events' => $profile === null ? [] : $this->sessions($profile, $from, $to)
                ->with(TrainerSessions::WITH)
                ->orderBy('starts_at')
                ->get()
                ->map(fn (Booking $booking) => [
                    'id' => $booking->id,
                    'start' => ClientBookingData::iso($booking->starts_at),
                    'end' => ClientBookingData::iso($booking->ends_at),
                    // For the link to the client's profile; null once the account is deleted.
                    'clientId' => $booking->client_id,
                    'clientName' => $booking->clientName(),
                    // The client's profile photo; null = the initials.
                    'clientAvatar' => $booking->client?->avatar,
                    // "Pacchetto 10 sedute · seduta 2 di 10" for the sessions of a package.
                    'serviceName' => BookingLabels::serviceForTrainer($booking),
                    // "Invita un amico": who comes with the client.
                    'guestNames' => BookingLabels::guestNames($booking),
                    'placeLabel' => $booking->place_label,
                    // "Chiama": the client's phone, or the one the trainer wrote.
                    'phone' => $booking->client->phone ?? $booking->trainerClient?->phone,
                    // "Seduta 2 di 10"; null for a single session.
                    'package' => TrainerPastSessions::packageProgress($booking),
                    // "Pagamento" in the details: the total of the session.
                    'priceCents' => $booking->price_cents,
                    'kind' => $booking->status === BookingStatus::Confirmed ? 'confirmed' : 'pending',
                    // "Aggiungi seduta": waiting for the client, not for the trainer.
                    'fromTrainer' => $booking->requested_by === BookingActor::Trainer,
                    // Someone without an account: only in this calendar, with their personal link.
                    'offApp' => $booking->isOffApp(),
                    'inviteLink' => $booking->isOffApp() && $published ? $booking->trainerClient?->inviteLink($profile) : null,
                    // "Aggiungi nota": the trainer's own.
                    'trainerNote' => $booking->trainer_note,
                    ...TrainerSessions::change($booking),
                ])
                ->all(),
            // The dots of the small month: how many sessions each day of the month of focus has.
            'monthCounts' => $profile === null ? (object) [] : $this->monthCounts($profile, $focus),
            // "Aggiungi seduta": who, what and where.
            'sessionOptions' => $profile === null ? null : $this->sessionOptions($profile),
            // "Sposta": the free times, only when the dialog asks for them.
            'rescheduleSlots' => Inertia::optional(fn () => TrainerSessions::rescheduleSlots($profile, $request->integer('sposta'))),
        ]);
    }

    /**
     * How many sessions each day of the month of `$focus` has, for the dots
     * of the small month: {"2026-11-17": 3}. Days without sessions are left out.
     *
     * @return array<string, int>|object
     */
    private function monthCounts(TrainerProfile $profile, CarbonImmutable $focus): array|object
    {
        $counts = $this->sessions($profile, $focus->startOfMonth(), $focus->startOfMonth()->addMonth())
            ->get(['starts_at'])
            ->countBy(fn (Booking $booking) => $booking->starts_at->timezone('Europe/Rome')->toDateString())
            ->all();

        // An empty month goes as {} (an object), not as [].
        return $counts === [] ? (object) [] : $counts;
    }

    /**
     * The sessions starting between two Rome days: confirmed, and the
     * requests still waiting (they take the slot too).
     *
     * @return HasMany<Booking, TrainerProfile>
     */
    private function sessions(TrainerProfile $profile, CarbonImmutable $from, CarbonImmutable $to): HasMany
    {
        return $profile->bookings()
            ->where(fn (Builder $query) => $query
                ->where('status', BookingStatus::Confirmed)
                ->orWhere(fn (Builder $query) => $query->awaitingAnswer()))
            ->where('starts_at', '>=', $from->utc())
            ->where('starts_at', '<', $to->utc());
    }

    /**
     * "Aggiungi seduta" and "Aggiungi pacchetto": the trainer's clients, the
     * single sessions they offer, their places (not "Online": that comes
     * with the online services) and the packages of "Servizi e prezzi".
     * A client with a package still to use has it chosen at first.
     *
     * @return array{clients: list<array{id: int, name: string, registered: bool, detail: string|null, package: array{id: int, name: string, remaining: int, minutes: int}|null}>, services: list<array{id: int, name: string, minutes: int, priceCents: int}>, places: list<array{id: int, label: string}>, packages: list<array{id: int, name: string, sessions: int, minutes: int, priceCents: int}>}
     */
    public function sessionOptions(TrainerProfile $profile): array
    {
        // Under the name in the list: the package still going, "Boxe · 7 di 10"
        // (the oldest one: the one about to end).
        $open = OpenPackages::of($profile)->filter(fn (array $item) => $item['recordId'] !== null);
        $going = $open->unique('recordId')
            ->mapWithKeys(fn (array $item) => [$item['recordId'] => $item['package']]);
        // What "Aggiungi seduta" uses up: the oldest one with sessions still to book.
        $bookable = $open->filter(fn (array $item) => $item['package']->remaining() > 0)
            ->unique('recordId')
            ->mapWithKeys(fn (array $item) => [$item['recordId'] => $item['package']]);

        return [
            'clients' => array_values($profile->clientRecords()->with('user')->get()
                ->map(function (TrainerClient $record) use ($going, $bookable): array {
                    /** @var ClientPackage|null $package */
                    $package = $going->get($record->id);
                    /** @var ClientPackage|null $next */
                    $next = $bookable->get($record->id);

                    return [
                        'id' => $record->id,
                        'name' => $record->user->name ?? $record->name,
                        // The profile photo; null = the initials.
                        'avatar' => $record->user?->avatar,
                        'registered' => $record->isRegistered(),
                        'detail' => $package === null ? null : "{$package->name} · ".($package->done_count ?? 0)." di {$package->sessions_total}",
                        'package' => $next === null ? null : [
                            'id' => $next->id,
                            'name' => $next->name,
                            'remaining' => $next->remaining(),
                            'minutes' => $next->minutes,
                        ],
                    ];
                })
                ->sortBy(fn (array $client) => mb_strtolower($client['name']))
                ->values()
                ->all()),
            'services' => array_values($profile->services()
                ->where('is_active', true)->where('kind', 'session')
                ->get()
                ->map(fn (Service $service) => [
                    'id' => $service->id,
                    'name' => $service->displayName(),
                    'minutes' => $service->minutes,
                    'priceCents' => $service->price_cents,
                ])
                ->all()),
            'places' => array_values($profile->places()->with(['city', 'gymProfile.city'])->get()
                ->reject(fn (TrainerPlace $place) => $place->type === PlaceType::Online)
                ->map(fn (TrainerPlace $place) => ['id' => $place->id, 'label' => $place->label()])
                ->all()),
            // "Aggiungi pacchetto": one of these fills the fields.
            'packages' => array_values($profile->services()
                ->where('is_active', true)->where('kind', 'package')
                ->orderBy('sort')
                ->get()
                ->map(fn (Service $service) => [
                    'id' => $service->id,
                    'name' => $service->displayName(),
                    'sessions' => $service->package_sessions ?? 1,
                    'minutes' => $service->minutes,
                    'priceCents' => $service->price_cents,
                ])
                ->all()),
        ];
    }

    /** The day in `?giorno=2026-11-01`; today when it is missing or not a real day. */
    private function focus(mixed $value, CarbonImmutable $today): CarbonImmutable
    {
        if (is_string($value)
            && preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $value, $parts) === 1
            && checkdate((int) $parts[2], (int) $parts[3], (int) $parts[1])) {
            return CarbonImmutable::parse($value, 'Europe/Rome')->startOfDay();
        }

        return $today;
    }
}
