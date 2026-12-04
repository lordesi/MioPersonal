<?php

namespace App\Http\Controllers\Admin;

use App\Enums\TrainerProfileStatus;
use App\Http\Controllers\Admin\Concerns\BuildsAdminArea;
use App\Http\Controllers\Controller;
use App\Models\TrainerProfile;
use App\Support\Admin\PlatformEvents;
use App\Support\Stats;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

/**
 * "Trainer": every trainer profile with where it stands (verification,
 * visible, suspended) and how it is going in the last 30 days, by page.
 * Filters by status and a search by name or email. "Sospendi" / "Riattiva"
 * are the ones of Utenti (AdminUserStatusController); the verification is
 * "Verifica trainer".
 */
class AdminTrainersController extends Controller
{
    use BuildsAdminArea;

    private const PER_PAGE = 25;

    /** "Ultimi 30 giorni" of the columns. */
    private const DAYS = 30;

    /** ?stato=… → which profiles. */
    public const FILTERS = ['tutti', 'verifica', 'approvati', 'visibili', 'rifiutati', 'sospesi'];

    public function __invoke(Request $request): Response
    {
        $filters = $request->validate([
            'stato' => ['nullable', 'string', Rule::in(self::FILTERS)],
            'cerca' => ['nullable', 'string', 'max:100'],
        ]);
        $status = $filters['stato'] ?? 'tutti';
        $search = trim((string) ($filters['cerca'] ?? ''));
        $since = now()->subDays(self::DAYS);

        $page = TrainerProfile::query()
            ->with(['user', 'city:id,name'])
            ->withCount([
                'bookings as requests_count' => fn (Builder $query) => $query->where('created_at', '>=', $since),
                'bookings as sessions_count' => fn (Builder $query) => $query->whereIn('id', PlatformEvents::completed()->where('ends_at', '>=', $since)->select('id')),
            ])
            ->when($status === 'verifica', fn (Builder $query) => $query->whereIn('status', [TrainerProfileStatus::Review, TrainerProfileStatus::Changes]))
            ->when($status === 'approvati', fn (Builder $query) => $query->where('status', TrainerProfileStatus::Approved))
            ->when($status === 'visibili', fn (Builder $query) => $query->published())
            ->when($status === 'rifiutati', fn (Builder $query) => $query->where('status', TrainerProfileStatus::Rejected))
            ->when($status === 'sospesi', fn (Builder $query) => $query->whereHas('user', fn (Builder $user) => $user->whereNotNull('suspended_at')))
            ->when($search !== '', function (Builder $query) use ($search) {
                $like = '%'.mb_strtolower($search).'%';
                $query->whereHas('user', fn (Builder $user) => $user
                    ->whereRaw("lower(first_name || ' ' || last_name) like ?", [$like])
                    ->orWhereRaw('lower(email) like ?', [$like]));
            })
            ->latest('id')
            ->paginate(self::PER_PAGE)
            ->withQueryString();

        /** @var list<TrainerProfile> $profiles */
        $profiles = $page->items();
        $ids = array_map(fn (TrainerProfile $profile) => $profile->id, $profiles);
        $visitors = Stats::uniqueVisitorsByProfile('trainer_profile_visitors', now('Europe/Rome')->subDays(self::DAYS - 1)->toDateString(), now('Europe/Rome')->toDateString(), $ids);
        $published = TrainerProfile::query()->published()->whereKey($ids)->pluck('id')->all();

        return Inertia::render('admin/trainers', [
            'adminArea' => $this->adminArea(),
            'filters' => ['stato' => $status, 'cerca' => $search === '' ? null : $search],
            'counts' => [
                'tutti' => TrainerProfile::query()->count(),
                'verifica' => TrainerProfile::query()->whereIn('status', [TrainerProfileStatus::Review, TrainerProfileStatus::Changes])->count(),
                'approvati' => TrainerProfile::query()->where('status', TrainerProfileStatus::Approved)->count(),
                'visibili' => TrainerProfile::query()->published()->count(),
                'rifiutati' => TrainerProfile::query()->where('status', TrainerProfileStatus::Rejected)->count(),
                'sospesi' => TrainerProfile::query()->whereHas('user', fn (Builder $user) => $user->whereNotNull('suspended_at'))->count(),
            ],
            'trainers' => [
                'rows' => array_map(fn (TrainerProfile $profile) => [
                    'id' => $profile->id,
                    'userId' => $profile->user_id,
                    'name' => $profile->user->name,
                    'email' => $profile->user->email,
                    'city' => $profile->city?->name,
                    'status' => $profile->status->value,
                    'published' => in_array($profile->id, $published, true),
                    'suspended' => $profile->user->suspended_at !== null,
                    'deletionAt' => $profile->user->deletionDate()?->toIso8601ZuluString(),
                    'joinedAt' => $profile->created_at?->toIso8601ZuluString(),
                    'lastActiveAt' => $profile->user->last_active_at?->toIso8601ZuluString(),
                    'rating' => $profile->rating(),
                    'ratingCount' => $profile->rating_count,
                    'visitors' => (int) ($visitors[$profile->id] ?? 0),
                    'requests' => (int) $profile->getAttribute('requests_count'),
                    'sessions' => (int) $profile->getAttribute('sessions_count'),
                    'responseMinutes' => $profile->response_minutes,
                    'profileHref' => route('trainers.show', $profile->slug, false),
                ], $profiles),
                'currentPage' => $page->currentPage(),
                'lastPage' => $page->lastPage(),
                'total' => $page->total(),
                'prevUrl' => $page->previousPageUrl(),
                'nextUrl' => $page->nextPageUrl(),
            ],
        ]);
    }
}
