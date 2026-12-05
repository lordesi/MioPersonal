<?php

use App\Http\Controllers\CspReportController;
use App\Http\Controllers\HealthController;
use App\Http\Middleware\EnsureAccountActive;
use App\Http\Middleware\EnsureAdminCan;
use App\Http\Middleware\EnsureFeatureOn;
use App\Http\Middleware\EnsureSessionCurrent;
use App\Http\Middleware\EnsureUserHasRole;
use App\Http\Middleware\EnsureUserIsAdmin;
use App\Http\Middleware\EnsureUsernameChosen;
use App\Http\Middleware\HandleInertiaRequests;
use App\Http\Middleware\MarkNotificationRead;
use App\Http\Middleware\ProtectStaging;
use App\Http\Middleware\RedirectLegacySlug;
use App\Http\Middleware\RedirectToCanonicalPath;
use App\Http\Middleware\RememberAcquisition;
use App\Http\Middleware\SecurityHeaders;
use App\Http\Middleware\ServerTiming;
use App\Http\Middleware\ThrottleSignups;
use App\Http\Middleware\TrackLastActivity;
use App\Support\Cloudflare;
use App\Support\ContentSecurityPolicy;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use Inertia\Inertia;
use Sentry\Laravel\Integration;
use Symfony\Component\HttpFoundation\Response;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
        // Outside the web group: browsers send these without cookies or CSRF token.
        then: function (): void {
            Route::post(ContentSecurityPolicy::REPORT_PATH, CspReportController::class)
                ->middleware('throttle:csp-reports')
                ->name('csp-report');

            // For the uptime monitor (docs/deploy.md "Monitoraggio"); /up only says Laravel boots.
            Route::get('/health', HealthController::class)
                ->middleware('throttle:health')
                ->name('health');
        },
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->encryptCookies(except: ['sidebar_state']);

        // Only requests for APP_URL (and its subdomains); off in local and in tests.
        $middleware->trustHosts();

        // The real visitor IP behind Cloudflare's proxy (see App\Support\Cloudflare).
        $middleware->trustProxies(
            at: Cloudflare::IP_RANGES,
            headers: Request::HEADER_X_FORWARDED_FOR | Request::HEADER_X_FORWARDED_PROTO,
        );

        $middleware->alias([
            'admin' => EnsureUserIsAdmin::class,
            // A permission of the team (App\Enums\AdminPermission), e.g. 'admin.can:users.manage'.
            'admin.can' => EnsureAdminCan::class,
            'role' => EnsureUserHasRole::class,
            'legacy-slug' => RedirectLegacySlug::class,
            // A part switched off in config/features.php: a 404.
            'feature' => EnsureFeatureOn::class,
        ]);

        $middleware->web(append: [
            // First of ours: a flood is turned away before any page work (see AppServiceProvider).
            'throttle:global',
            // A session ended from another device (EndSessions) goes back to the login.
            EnsureSessionCurrent::class,
            // A push opened (?notifica=): read, before the bell's number is shared.
            MarkNotificationRead::class,
            HandleInertiaRequests::class,
            // After Inertia: its redirects become 303 for PUT/PATCH/DELETE.
            EnsureAccountActive::class,
            // Accounts from before the usernames confirm theirs once.
            EnsureUsernameChosen::class,
            // No AddLinkHeadersForPreloadedAssets: it copied the ~100 <link rel="modulepreload">
            // of the <head> into a 15 KB `Link` header (17 KB of headers in all), over the 16 KB
            // that Node.js and some link-preview bots accept. Sent with the HTML, it saved nothing.
            TrackLastActivity::class,
            RememberAcquisition::class,
            ThrottleSignups::class,
        ]);
        // First, so its headers are on every response of the group (429s included); then
        // one address per page ("/milano/" and "/Milano" go to "/milano"), before any page work.
        $middleware->web(prepend: [SecurityHeaders::class, RedirectToCanonicalPath::class]);
        // Staging only: the password and "noindex", before anything else runs.
        $middleware->prepend(ProtectStaging::class);
        // Outermost: the time of every response (pages, redirects, 404, 429…) in DevTools.
        $middleware->prepend(ServerTiming::class);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $wantsJson = fn (Request $request) => $request->is('api/*') || $request->expectsJson();

        $exceptions->shouldRenderJsonWhen($wantsJson);

        // Error tracking (Sentry). Without a DSN it does nothing.
        Integration::handles($exceptions);

        // Our own pages instead of Laravel's English ones: "Questa pagina non esiste (più)."
        // for 404, public/error for the others. With APP_DEBUG a 500 keeps Laravel's
        // page, which shows what went wrong.
        $exceptions->respond(function (Response $response, Throwable $exception, Request $request) use ($wantsJson) {
            $status = $response->getStatusCode();

            if ($wantsJson($request)) {
                return $response;
            }

            // An address with no route for that method (e.g. GET settings/profile, which
            // only deletes; or a PATCH that the GET-only fallback route catches): for
            // the visitor it's a page that doesn't exist.
            if ($status === 405) {
                $status = 404;
            }

            if (! in_array($status, [403, 404, 419, 429, 500, 503], true)) {
                return $response;
            }

            if ($status === 500 && config('app.debug')) {
                return $response;
            }

            $page = $status === 404
                ? Inertia::render('public/not-found')
                : Inertia::render('public/error', ['status' => $status]);

            return $page->toResponse($request)->setStatusCode($status);
        });
    })->create();
