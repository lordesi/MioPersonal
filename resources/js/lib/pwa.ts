/**
 * The service worker (public/sw.js) and what the push notifications need to
 * know about the app on the home screen (public/manifest.webmanifest).
 *
 * The site never offers to install the app: no popup, no menu entry. The
 * browser's own install mini-bar stays hidden too.
 */

/** Called once by app.tsx: the service worker and the install event. */
export function setUpPwa(): void {
    if (typeof window === 'undefined') {
        return;
    }

    // Chrome on Android would show its own "Installa l'app" mini-bar.
    window.addEventListener('beforeinstallprompt', (event) =>
        event.preventDefault(),
    );

    if ('serviceWorker' in navigator) {
        // After the page: the service worker never slows down the first load.
        window.addEventListener('load', () => {
            navigator.serviceWorker
                .register('/sw.js', { scope: '/' })
                .catch(() => undefined);
        });
    }
}

/** Opened from the icon on the home screen, not in a browser tab. */
export function isStandalone(): boolean {
    if (typeof window === 'undefined') {
        return false;
    }

    return (
        window.matchMedia('(display-mode: standalone)').matches ||
        (navigator as Navigator & { standalone?: boolean }).standalone === true
    );
}

/** iPhone and iPad (also the iPad that says it's a Mac). */
export function isIos(): boolean {
    if (typeof navigator === 'undefined') {
        return false;
    }

    return (
        /iphone|ipad|ipod/i.test(navigator.userAgent) ||
        (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
    );
}
