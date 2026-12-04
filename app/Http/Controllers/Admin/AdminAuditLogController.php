<?php

namespace App\Http\Controllers\Admin;

use App\Enums\UserRole;
use App\Http\Controllers\Admin\Concerns\BuildsAdminArea;
use App\Http\Controllers\Controller;
use App\Models\AdminActivity;
use App\Models\User;
use App\Support\TrainerSlots;
use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;

/**
 * "Registro attività": every action of the team, the newest first, by page,
 * with filters by member, kind of action (the part before the dot, e.g.
 * "user", "trainer", "review") and days. Never changed nor deleted.
 */
class AdminAuditLogController extends Controller
{
    use BuildsAdminArea;

    private const PER_PAGE = 50;

    public function __invoke(Request $request): Response
    {
        $filters = $request->validate([
            'admin' => ['nullable', 'integer', 'min:1'],
            'azione' => ['nullable', 'string', 'max:30', 'regex:/^[a-z_]+$/'],
            'dal' => ['nullable', 'date_format:Y-m-d'],
            'al' => ['nullable', 'date_format:Y-m-d', 'after_or_equal:dal'],
        ]);

        $page = AdminActivity::query()
            ->with('admin')
            ->when($filters['admin'] ?? null, fn ($query, $id) => $query->where('admin_id', $id))
            ->when($filters['azione'] ?? null, fn ($query, $kind) => $query->where('action', 'like', $kind.'.%'))
            ->when($filters['dal'] ?? null, fn ($query, $day) => $query->where('created_at', '>=', CarbonImmutable::parse($day, TrainerSlots::TIMEZONE)->startOfDay()->utc()))
            ->when($filters['al'] ?? null, fn ($query, $day) => $query->where('created_at', '<=', CarbonImmutable::parse($day, TrainerSlots::TIMEZONE)->endOfDay()->utc()))
            ->latest('id')
            ->paginate(self::PER_PAGE)
            ->withQueryString();

        return Inertia::render('admin/audit', [
            'adminArea' => $this->adminArea(),
            'filters' => [
                'admin' => isset($filters['admin']) ? (int) $filters['admin'] : null,
                'azione' => $filters['azione'] ?? null,
                'dal' => $filters['dal'] ?? null,
                'al' => $filters['al'] ?? null,
            ],
            // Also who left the team: their lines stay.
            'admins' => User::query()
                ->whereIn('id', AdminActivity::query()->whereNotNull('admin_id')->distinct()->select('admin_id'))
                ->orWhere('role', UserRole::Admin)
                ->orderBy('first_name')
                ->get()
                ->map(fn (User $user) => ['id' => $user->id, 'name' => $user->name])
                ->all(),
            'kinds' => AdminActivity::query()
                ->distinct()
                ->pluck('action')
                ->map(fn (string $action) => Str::before($action, '.'))
                ->unique()
                ->sort()
                ->values()
                ->all(),
            'activity' => [
                'rows' => collect($page->items())->map(fn (AdminActivity $activity) => [
                    ...$activity->toRow(),
                    'ipAddress' => $activity->ip_address,
                ])->all(),
                'currentPage' => $page->currentPage(),
                'lastPage' => $page->lastPage(),
                'total' => $page->total(),
                'prevUrl' => $page->previousPageUrl(),
                'nextUrl' => $page->nextPageUrl(),
            ],
        ]);
    }
}
