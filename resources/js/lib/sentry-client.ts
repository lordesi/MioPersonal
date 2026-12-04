import { captureException, init } from '@sentry/react';
import { scrubBreadcrumb, scrubEvent } from '@/lib/sentry-scrub';

/**
 * The part of the error reporter that comes from Sentry: loaded by lib/sentry.ts
 * after the page has started, never with it. Named imports only, so the build
 * keeps out what we don't use (Profiler, router integrations…).
 *
 * No cookies, no performance tracing, no session replay: only the errors, to
 * stay in the free quota.
 */
export function start(dsn: string): void {
    init({
        dsn,
        environment: import.meta.env.VITE_SENTRY_ENVIRONMENT || 'production',
        tracesSampleRate: 0,
        // Noise that isn't ours: browser extensions, a lost connection, a tab left
        // open across a deploy (the old chunks are gone).
        ignoreErrors: [
            'ResizeObserver loop',
            'Failed to fetch',
            'Load failed',
            'NetworkError',
            'Importing a module script failed',
            'Failed to fetch dynamically imported module',
        ],
        denyUrls: [/^chrome-extension:\/\//, /^moz-extension:\/\//],
        // Secret codes in the addresses (password reset, email confirmation,
        // invitations) and the email in the query string never leave the browser.
        beforeBreadcrumb: (breadcrumb) => scrubBreadcrumb(breadcrumb),
        beforeSend: (event) => scrubEvent(event),
    });
}

export { captureException };
