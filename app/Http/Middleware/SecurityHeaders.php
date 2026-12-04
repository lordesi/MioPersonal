<?php

namespace App\Http\Middleware;

use App\Support\ContentSecurityPolicy;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Vite;
use Symfony\Component\HttpFoundation\Response;

/**
 * Security headers on every page:
 * - no other site can show ours in a frame (clickjacking: an invisible frame
 *   that makes the user click "Annulla prenotazione" or "Elimina account");
 * - the browser doesn't guess file types, and other sites get only our domain
 *   as referrer, not the full address;
 * - camera off; the microphone only for us (the voice messages of "Messaggi"),
 *   and the position too (lib/geo.ts, "vicino a me");
 * - pages of logged-in users are never cached (by the browser or a CDN);
 * - in production over HTTPS, the browser keeps using HTTPS (HSTS).
 *
 * - the full Content-Security-Policy (App\Support\ContentSecurityPolicy) on the
 *   HTML pages: the browser blocks what it doesn't allow and tells /csp-report.
 *   It is a second Content-Security-Policy header next to frame-ancestors (the
 *   browser applies both). With CSP_REPORT_ONLY=true (config app.csp_report_only)
 *   it goes back to Content-Security-Policy-Report-Only: nothing blocked, only
 *   reported. The nonce is the one Vite puts on its tags.
 */
class SecurityHeaders
{
    public function handle(Request $request, Closure $next): Response
    {
        $nonce = Vite::useCspNonce();

        $response = $next($request);
        $headers = $response->headers;

        $headers->set('X-Frame-Options', 'DENY');
        $headers->set('Content-Security-Policy', "frame-ancestors 'none'");

        if (str_contains((string) $headers->get('Content-Type'), 'text/html')) {
            $policy = ContentSecurityPolicy::header(
                $nonce,
                Vite::isRunningHot() ? trim((string) file_get_contents(Vite::hotFile())) : null,
            );

            if (config()->boolean('app.csp_report_only')) {
                $headers->set('Content-Security-Policy-Report-Only', $policy);
            } else {
                $headers->set('Content-Security-Policy', $policy, false);
            }
        }
        $headers->set('X-Content-Type-Options', 'nosniff');
        $headers->set('Referrer-Policy', 'strict-origin-when-cross-origin');
        $headers->set('Permissions-Policy', 'camera=(), microphone=(self), geolocation=(self), payment=(), usb=()');

        if ($request->user() !== null) {
            $headers->set('Cache-Control', 'no-store, private');
        }

        if (app()->isProduction() && $request->isSecure()) {
            $headers->set('Strict-Transport-Security', 'max-age=31536000');
        }

        return $response;
    }
}
