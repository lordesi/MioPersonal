/**
 * The optional categories of the cookie banner: the technical ones are always on.
 * `marketing` stays false: no marketing tool exists (lib/cookie-catalog.ts).
 */
export type CookieConsent = {
    analytics: boolean;
    marketing: boolean;
};

/** "Rifiuta tutti": only the technical cookies. */
export const refuseAll: CookieConsent = { analytics: false, marketing: false };

/**
 * "Accetta tutti": every category that exists today. Marketing is not
 * accepted on behalf of tools that don't exist: when one is added, the policy
 * version goes up (CookieConsent::POLICY_VERSION) and the banner asks again.
 */
export const acceptAll: CookieConsent = { analytics: true, marketing: false };

const openEvent = 'mp:open-cookie-settings';

/** Opens "Impostazioni cookie" from anywhere: footer, cookie policy… */
export function openCookieSettings() {
    window.dispatchEvent(new Event(openEvent));
}

/** Calls `open` when someone asks for "Impostazioni cookie"; returns the cleanup. */
export function onOpenCookieSettings(open: () => void) {
    window.addEventListener(openEvent, open);

    return () => window.removeEventListener(openEvent, open);
}

const beaconSource = 'https://static.cloudflareinsights.com/beacon.min.js';
const beaconMarker = 'data-mp-analytics';

/**
 * Runs on every page with the saved choice, and only then: before a choice
 * nothing optional is loaded.
 * - Statistiche: the Cloudflare Web Analytics beacon (no cookies; "spa"
 *   counts the Inertia pages too). The `mp_visitor` cookie is set by the
 *   server, which reads the same choice (App\Support\Stats).
 * A script already running can't be stopped: when the consent is withdrawn
 * the page is loaded again, without it.
 */
export function applyConsent(
    consent: CookieConsent,
    cloudflareToken: string | null,
) {
    const beacon = document.querySelector(`script[${beaconMarker}]`);

    if (!consent.analytics) {
        if (beacon) {
            window.location.reload();
        }

        return;
    }

    if (beacon || !cloudflareToken) {
        return;
    }

    const script = document.createElement('script');
    script.defer = true;
    script.src = beaconSource;
    script.setAttribute(beaconMarker, '');
    script.setAttribute(
        'data-cf-beacon',
        JSON.stringify({ token: cloudflareToken, spa: true }),
    );
    document.head.appendChild(script);
}
