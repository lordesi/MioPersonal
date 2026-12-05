<?php

namespace App\Http\Middleware;

use App\Enums\TrainerProfileStatus;
use App\Enums\UserRole;
use App\Models\Conversation;
use App\Models\CookieConsent;
use App\Models\User;
use App\Support\Features;
use App\Support\Stats;
use App\Support\TrainerAreas;
use App\Support\TrainerTabCounts;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Middleware;
use Sentry\State\Scope;

class HandleInertiaRequests extends Middleware
{
    /** The municipalities in the footer ("Personal trainer a Milano"). */
    private const FOOTER_PLACES = 6;

    /**
     * The root template that's loaded on the first page visit.
     *
     * @see https://inertiajs.com/server-side-setup#root-template
     *
     * @var string
     */
    protected $rootView = 'app';

    /**
     * Pages rendered in the browser only: server-side rendering (resources/js/ssr.tsx)
     * is for what search engines read, the public pages. The private areas and the
     * account forms skip it, so they don't load the Node server.
     *
     * @var array<int, string>
     */
    protected $withoutSsr = [
        'area-cliente*',
        'area-trainer*',
        'area-palestra*',
        'admin*',
        'dashboard',
        'impostazioni*',
        'profilo',
        'preferiti',
        'prenotazioni*',
        'completa-profilo',
        'registrazione/*',
        'trainer/*/prenota',
        'login',
        'register',
        'forgot-password',
        'reset-password/*',
        'email/*',
        'user/*',
        'settings*',
        'dev/*',
        'account/*',
    ];

    /**
     * Tells Sentry who hit the error: only the id and the role, never name or email.
     */
    public function handle(Request $request, \Closure $next)
    {
        $user = $request->user();

        if ($user !== null && class_exists(Scope::class)) {
            \Sentry\configureScope(function (Scope $scope) use ($user): void {
                $scope->setUser(['id' => (string) $user->getKey()]);
                $scope->setTag('role', $user->role->value);
            });
        }

        return parent::handle($request, $next);
    }

    /**
     * Determines the current asset version.
     *
     * @see https://inertiajs.com/asset-versioning
     */
    public function version(Request $request): ?string
    {
        return parent::version($request);
    }

    /**
     * Define the props that are shared by default.
     *
     * @see https://inertiajs.com/shared-data
     *
     * @return array<string, mixed>
     */
    public function share(Request $request): array
    {
        return [
            ...parent::share($request),
            'name' => config('app.name'),
            // Gyms, courses and events: off hides their menus and sections (lib/features.ts).
            'features' => Features::all(),
            'auth' => [
                // Only what the pages use (types/auth.ts): not the whole model, which
                // also holds the phone, acquisition data and the activity times.
                'user' => $request->user()?->only(['id', 'name', 'username', 'email', 'avatar', 'email_verified_at', 'role']),
                // The number on the bell (components/layout/notification-bell.tsx).
                'unreadNotifications' => fn () => $request->user()?->unreadNotifications()->count() ?? 0,
                // The number on "Preferiti" in the account menu (the same trainers and gyms as the page).
                'favoritesCount' => fn () => ($counts = $this->favoriteCounts($request)) === null ? null : $counts['trainers'] + $counts['gyms'],
                // The numbers on the "Preferiti" filter of the two searches.
                'favoriteCounts' => fn () => $this->favoriteCounts($request),
                // "Vedi profilo pubblico" in the account menu: trainers and gyms only.
                'publicProfileHref' => fn () => $this->publicProfileHref($request),
            ],
            // The client area's menu: the dot on "Messaggi" (null for the other roles).
            'clientArea' => fn () => $this->clientArea($request),
            // The dots of the trainer's tab bar on the public pages; null for the other roles.
            'trainerTabs' => fn () => $this->trainerTabs($request),
            // For "Attiva le notifiche" (lib/push.ts); null hides it (no keys in the .env).
            'vapidPublicKey' => fn () => $request->user() === null ? null : (config('webpush.vapid.public_key') ?: null),
            'sidebarOpen' => ! $request->hasCookie('sidebar_state') || $request->cookie('sidebar_state') === 'true',
            // null shows the cookie banner.
            'cookieConsent' => CookieConsent::current($request),
            // The Cloudflare Web Analytics beacon (public token): loaded by lib/cookie-consent.ts
            // only after "Statistiche" is accepted; null without the token in the .env.
            'cloudflareAnalyticsToken' => config('services.cloudflare.analytics_token') ?: null,
            // "Personal trainer a Milano…" in the footer: the municipalities with more trainers
            // (links for people and search engines). Sent once, then kept by the browser. Without
            // the database (an error page while it is down) none: the page must still show.
            'footerPlaces' => Inertia::once(fn () => rescue(fn () => TrainerAreas::topCities(self::FOOTER_PLACES), [], report: false)),
            // Prefetched pages only: the views and searches to count if the page is shown (lib/prefetch.ts).
            ...($request->header('Purpose') === 'prefetch' ? ['pendingVisit' => fn () => Stats::pendingToken($request)] : []),
        ];
    }

    /**
     * The saved trainers and gyms still public; null for guests and the other roles.
     * Counted once per request (kept on the request): both props read it.
     *
     * @return array{trainers: int, gyms: int}|null
     */
    private function favoriteCounts(Request $request): ?array
    {
        /** @var User|null $user */
        $user = $request->user();

        if ($user?->role !== UserRole::Client) {
            return null;
        }

        /** @var array{trainers: int, gyms: int} */
        return $request->attributes->get('favoriteCounts') ?? tap([
            'trainers' => $user->favoriteTrainers()->where('trainer_profiles.status', TrainerProfileStatus::Approved)->count(),
            'gyms' => Features::gyms() ? $user->favoriteGyms()->approved()->count() : 0,
        ], fn (array $counts) => $request->attributes->set('favoriteCounts', $counts));
    }

    /**
     * unreadChats: the conversations with messages from a trainer the client
     * hasn't read yet.
     *
     * @return array{unreadChats: int}|null
     */
    private function clientArea(Request $request): ?array
    {
        /** @var User|null $user */
        $user = $request->user();

        if ($user?->role !== UserRole::Client) {
            return null;
        }

        return [
            'unreadChats' => Conversation::query()
                ->whereNotNull('last_message_at')
                ->where(fn ($unread) => $unread->whereNull('client_read_at')->orWhereColumn('client_read_at', '<', 'last_message_at'))
                ->whereHas('trainerClient', fn ($record) => $record->where('user_id', $user->id))
                ->count(),
        ];
    }

    /**
     * The dots of the trainer's tab bar, for the public pages (home, searches)
     * where a trainer keeps the bar of the area.
     *
     * @return array{pendingCount: int, unreadChats: int}|null
     */
    private function trainerTabs(Request $request): ?array
    {
        /** @var User|null $user */
        $user = $request->user();

        return $user?->role === UserRole::Trainer ? TrainerTabCounts::for($user->trainerProfile) : null;
    }

    /** The trainer's or the gym's public page (also before it is published: a preview). */
    private function publicProfileHref(Request $request): ?string
    {
        /** @var User|null $user */
        $user = $request->user();

        return match ($user?->role) {
            UserRole::Trainer => $user->trainerProfile === null ? null : route('trainers.show', $user->trainerProfile->slug, false),
            UserRole::Gym => $user->gymProfile === null ? null : route('gyms.show', $user->gymProfile->slug, false),
            default => null,
        };
    }
}
