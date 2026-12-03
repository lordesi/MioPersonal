<?php

namespace App\Models;

use App\Enums\BookingStatus;
use App\Enums\GymLinkStatus;
use App\Enums\PlaceType;
use App\Enums\TrainerExperience;
use App\Enums\TrainerProfileStatus;
use App\Enums\UserRole;
use App\Observers\IndexNowObserver;
use Carbon\CarbonImmutable;
use Database\Factories\TrainerProfileFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\ObservedBy;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

/**
 * The public profile of a trainer: one per trainer user. It shows up in the
 * site only once the team approves it (status "approved").
 *
 * @property int $id
 * @property int $user_id
 * @property string $slug the username of the owner: /trainer/{slug}
 * @property string|null $legacy_slug the link from before the usernames, redirected to the current one
 * @property string $headline
 * @property string $bio
 * @property TrainerExperience $experience
 * @property string|null $instagram the username only ("giulia.fit"), shown to everyone
 * @property list<string>|null $goals slugs of the `goals` table; null = not chosen yet
 * @property int|null $city_id
 * @property TrainerProfileStatus $status
 * @property CarbonImmutable|null $status_changed_at
 * @property CarbonImmutable|null $approved_at
 * @property bool $visible_in_search
 * @property bool $accepts_bookings "Chi può prenotarti" not "Nessuno": clients can book online
 * @property bool $accepts_new_clients with accepts_bookings: new clients too, not only the trainer's own
 * @property CarbonImmutable|null $paused_until
 * @property CarbonImmutable|null $paused_at "Metti in pausa" without an end; null = active
 * @property int $notice_hours
 * @property int $booking_window_days
 * @property int|null $max_sessions_per_day null = "Nessun limite"
 * @property int $free_cancellation_hours
 * @property int $confirm_hours
 * @property bool $auto_confirm
 * @property list<int> $session_minutes the bookable durations, e.g. [60, 120]
 * @property bool $show_phone
 * @property bool $show_email
 * @property bool $show_whatsapp
 * @property string|null $arrival_notes
 * @property bool $trains_online
 * @property bool $trains_in_person
 * @property int|null $price_from_cents
 * @property CarbonImmutable|null $next_free_slot_at
 * @property int $rating_count
 * @property int $rating_sum
 * @property int|null $response_minutes
 * @property CarbonImmutable|null $created_at
 * @property CarbonImmutable|null $updated_at
 * @property-read User $user
 * @property-read City|null $city
 */
#[ObservedBy(IndexNowObserver::class)]
#[Fillable([
    'headline', 'bio', 'experience', 'instagram', 'goals', 'city_id',
    'visible_in_search', 'accepts_bookings', 'accepts_new_clients', 'paused_until',
    'notice_hours', 'booking_window_days',
    'max_sessions_per_day', 'free_cancellation_hours', 'auto_confirm',
    'session_minutes',
    'show_phone', 'show_email', 'show_whatsapp', 'arrival_notes',
])]
class TrainerProfile extends Model
{
    /** @use HasFactory<TrainerProfileFactory> */
    use HasFactory;

    public const MAX_DISCIPLINES = 5;

    /** Photos of the carousel besides the profile photo ("Foto della galleria"). */
    public const MAX_GALLERY_PHOTOS = 8;

    /** "Durate prenotabili": 30 min, 1 ora, 1 ora e mezza, 2 ore, 2 ore e mezza, 3 ore. */
    public const SESSION_MINUTES = [30, 60, 90, 120, 150, 180];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'experience' => TrainerExperience::class,
            'goals' => 'array',
            'status' => TrainerProfileStatus::class,
            'status_changed_at' => 'datetime',
            'approved_at' => 'datetime',
            'visible_in_search' => 'boolean',
            'accepts_bookings' => 'boolean',
            'accepts_new_clients' => 'boolean',
            'paused_until' => 'datetime',
            'paused_at' => 'datetime',
            // Forms with files send numbers as text: always read them as integers.
            'notice_hours' => 'integer',
            'booking_window_days' => 'integer',
            'max_sessions_per_day' => 'integer',
            'free_cancellation_hours' => 'integer',
            'confirm_hours' => 'integer',
            'auto_confirm' => 'boolean',
            'session_minutes' => 'array',
            'show_phone' => 'boolean',
            'show_email' => 'boolean',
            'show_whatsapp' => 'boolean',
            'trains_online' => 'boolean',
            'trains_in_person' => 'boolean',
            'price_from_cents' => 'integer',
            'next_free_slot_at' => 'datetime',
            'rating_count' => 'integer',
            'rating_sum' => 'integer',
        ];
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /**
     * The main city (empty for online-only trainers).
     *
     * @return BelongsTo<City, $this>
     */
    public function city(): BelongsTo
    {
        return $this->belongsTo(City::class);
    }

    /**
     * In the trainer's order.
     *
     * @return BelongsToMany<Discipline, $this>
     */
    public function disciplines(): BelongsToMany
    {
        return $this->belongsToMany(Discipline::class, 'trainer_profile_discipline')
            ->withPivot('sort')
            ->orderByPivot('sort');
    }

    /**
     * The other cities where the trainer goes (home and park sessions).
     *
     * @return BelongsToMany<City, $this>
     */
    public function otherCities(): BelongsToMany
    {
        return $this->belongsToMany(City::class, 'trainer_profile_city')->orderBy('name');
    }

    /**
     * @return HasMany<TrainerPlace, $this>
     */
    public function places(): HasMany
    {
        return $this->hasMany(TrainerPlace::class)->orderBy('sort');
    }

    /**
     * Every request and invitation with gyms, whatever the status.
     *
     * @return HasMany<GymTrainerLink, $this>
     */
    public function gymLinks(): HasMany
    {
        return $this->hasMany(GymTrainerLink::class);
    }

    /**
     * The gyms where the trainer works: both sides agreed.
     *
     * @return BelongsToMany<GymProfile, $this>
     */
    public function gyms(): BelongsToMany
    {
        return $this->belongsToMany(GymProfile::class, 'gym_trainer')
            ->wherePivot('status', GymLinkStatus::Accepted->value)
            ->withPivot('id')
            ->withTimestamps()
            ->orderBy('gym_profiles.name');
    }

    /**
     * @return HasMany<Service, $this>
     */
    public function services(): HasMany
    {
        return $this->hasMany(Service::class)->orderBy('sort');
    }

    /**
     * @return HasMany<TrainerPhoto, $this>
     */
    public function photos(): HasMany
    {
        return $this->hasMany(TrainerPhoto::class)->orderBy('sort');
    }

    /**
     * The profile photo.
     *
     * @return HasOne<TrainerPhoto, $this>
     */
    public function portrait(): HasOne
    {
        return $this->hasOne(TrainerPhoto::class)->where('is_portrait', true);
    }

    /**
     * The other photos of the carousel, in the trainer's order.
     *
     * @return HasMany<TrainerPhoto, $this>
     */
    public function galleryPhotos(): HasMany
    {
        return $this->hasMany(TrainerPhoto::class)->where('is_portrait', false)->orderBy('sort')->orderBy('id');
    }

    /**
     * @return HasMany<TrainerDocument, $this>
     */
    public function documents(): HasMany
    {
        return $this->hasMany(TrainerDocument::class)->orderBy('sort');
    }

    /**
     * The socials linked with OAuth (icons of the public profile).
     *
     * @return HasMany<TrainerSocialAccount, $this>
     */
    public function socialAccounts(): HasMany
    {
        return $this->hasMany(TrainerSocialAccount::class);
    }

    /**
     * The trainer's own list of clients ("Clienti").
     *
     * @return HasMany<TrainerClient, $this>
     */
    public function clientRecords(): HasMany
    {
        return $this->hasMany(TrainerClient::class);
    }

    /**
     * The Google account linked to write the sessions on its calendar.
     *
     * @return HasOne<TrainerCalendarConnection, $this>
     */
    public function calendarConnection(): HasOne
    {
        return $this->hasOne(TrainerCalendarConnection::class);
    }

    /**
     * The team's decisions, newest first.
     *
     * @return HasMany<TrainerProfileReview, $this>
     */
    public function decisions(): HasMany
    {
        return $this->hasMany(TrainerProfileReview::class)->latest('created_at')->latest('id');
    }

    /**
     * @return HasMany<TrainerWorkingHour, $this>
     */
    public function workingHours(): HasMany
    {
        return $this->hasMany(TrainerWorkingHour::class)->orderBy('weekday')->orderBy('starts_at');
    }

    /**
     * Days with their own hours (or closed) instead of the weekly ones, by date.
     *
     * @return HasMany<TrainerDayOverride, $this>
     */
    public function dayOverrides(): HasMany
    {
        return $this->hasMany(TrainerDayOverride::class)->orderBy('date');
    }

    /**
     * @return HasMany<Booking, $this>
     */
    public function bookings(): HasMany
    {
        return $this->hasMany(Booking::class);
    }

    /**
     * The packages the clients bought (or are buying) from this trainer.
     *
     * @return HasMany<ClientPackage, $this>
     */
    public function clientPackages(): HasMany
    {
        return $this->hasMany(ClientPackage::class);
    }

    /**
     * The clients' reviews, hidden ones included: use notHidden() for the public ones.
     *
     * @return HasMany<Review, $this>
     */
    public function reviews(): HasMany
    {
        return $this->hasMany(Review::class);
    }

    /**
     * "Chi può prenotarti": whether this client (null = a guest) can book
     * online. "Solo i miei clienti" lets in who already booked this trainer
     * or is in their "Clienti" list.
     */
    public function acceptsBookingsFrom(?User $client): bool
    {
        if (! $this->acceptsBookings()) {
            return false;
        }

        if ($this->accepts_new_clients) {
            return true;
        }

        return $client !== null && (
            $this->bookings()->where('client_id', $client->id)->exists()
            || $this->clientRecords()->where('user_id', $client->id)->exists()
        );
    }

    /**
     * "Chi può prenotarti" is not "Nessuno". A profile just created and not
     * read again has no value yet: the database default, true.
     */
    public function acceptsBookings(): bool
    {
        return $this->accepts_bookings ?? true;
    }

    /** What "Chi può prenotarti" is set to: 'all', 'clients' or 'none'. */
    public function bookableBy(): string
    {
        return match (true) {
            ! $this->acceptsBookings() => 'none',
            ! $this->accepts_new_clients => 'clients',
            default => 'all',
        };
    }

    /**
     * The client already booked this trainer: a request waiting for an answer
     * or confirmed (also in the past). Declined, cancelled and expired ones
     * don't count. Then the first session is not for them any more.
     */
    public function hasBookingFrom(User $client): bool
    {
        return $this->bookings()
            ->where('client_id', $client->id)
            ->whereIn('status', BookingStatus::active())
            ->exists();
    }

    /**
     * Approved, switched on in "Visibile nella ricerca" and not paused with
     * "Metti in pausa": search and home. A pause with dates (paused_until)
     * still shows up: it just has no free slots.
     *
     * @param  Builder<self>  $query
     */
    public function scopePublished(Builder $query): void
    {
        // Qualified: through gym_trainer, the pivot has a `status` too.
        $query->where($query->qualifyColumn('status'), TrainerProfileStatus::Approved)
            ->where($query->qualifyColumn('visible_in_search'), true)
            ->whereNull($query->qualifyColumn('paused_at'))
            // Suspended by the team, or the account is being deleted.
            ->whereHas('user', fn (Builder $user) => $user->active());
    }

    /**
     * The public profile with the utm_* that say where the visit comes from,
     * so Admin · Statistiche shows what works ("Condividi profilo", a badge).
     */
    public function shareLink(string $source, string $medium): string
    {
        return route('trainers.show', [
            'slug' => $this->slug,
            'utm_source' => $source,
            'utm_medium' => $medium,
            'utm_campaign' => $this->slug,
        ]);
    }

    /**
     * Trains in person in the city (main city, one of the others, or a gym
     * there). The search also shows the online-only trainers in every city:
     * this scope leaves them out, for the city pages given to search engines
     * (see SitemapController). A province or a region: the ids of its
     * municipalities (App\Support\Areas::cityIds()).
     *
     * @param  Builder<self>  $query
     * @param  int|Builder<City>  $cities
     */
    public function scopeBasedIn(Builder $query, int|Builder $cities): void
    {
        $query->where(fn (Builder $inCity) => $inCity
            ->whereIn('city_id', is_int($cities) ? [$cities] : $cities)
            ->orWhereHas('otherCities', fn (Builder $other) => $other->whereIn('cities.id', is_int($cities) ? [$cities] : $cities))
            // Only while the gym is public: a gym suspended or taken back for review doesn't count.
            ->orWhereHas('places', fn (Builder $place) => $place->where('type', PlaceType::Gym)->whereIn('city_id', is_int($cities) ? [$cities] : $cities)
                ->whereHas('gymProfile', fn (Builder $gym) => $gym->approved())));
    }

    /**
     * Approved and the owner active, even when hidden from the search or
     * paused: it can still organize events with others (as GymProfile::scopeApproved).
     *
     * @param  Builder<self>  $query
     */
    public function scopeApproved(Builder $query): void
    {
        $query->where($query->qualifyColumn('status'), TrainerProfileStatus::Approved)
            ->whereHas('user', fn (Builder $user) => $user->active());
    }

    public function isApproved(): bool
    {
        return $this->status === TrainerProfileStatus::Approved;
    }

    /**
     * The public page: anyone once approved (even if hidden from the search,
     * it stays reachable with the link). Before that, only its trainer and the team.
     * A suspended account, or one being deleted, only the team.
     */
    public function isViewableBy(?User $user): bool
    {
        if ($user?->role === UserRole::Admin) {
            return true;
        }

        if (! $this->ownerIsActive()) {
            return false;
        }

        return $this->isApproved() || $user?->id === $this->user_id;
    }

    /** "https://www.instagram.com/giulia.fit/"; only with `instagram` set. */
    public function instagramUrl(): string
    {
        return "https://www.instagram.com/{$this->instagram}/";
    }

    /** Not suspended and not being deleted: can be seen and booked. */
    public function ownerIsActive(): bool
    {
        return $this->user->suspended_at === null && $this->user->deletion_scheduled_at === null;
    }

    /** Average rating with one decimal, null without reviews ("Nuovo"). */
    public function rating(): ?float
    {
        return $this->rating_count > 0 ? round($this->rating_sum / $this->rating_count, 1) : null;
    }

    /**
     * Counts again the reviews that are not hidden into rating_count and
     * rating_sum, the fields read by search, cards and profile. Call it after
     * a review is added, hidden or shown again.
     */
    public function refreshRating(): void
    {
        $reviews = $this->reviews()->notHidden();

        $this->forceFill([
            'rating_count' => $reviews->count(),
            'rating_sum' => (int) $reviews->sum('rating'),
        ])->save();
    }

    /**
     * The link of today for a link from before the usernames ("giulia-rossi-2"
     * → "giuliafit"), so the QR codes already shared still open the page.
     */
    public static function currentSlug(string $legacySlug): ?string
    {
        return self::query()->where('legacy_slug', $legacySlug)->value('slug');
    }
}
