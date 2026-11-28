import type { Page, SharedPageProps } from '@inertiajs/core';
import { router } from '@inertiajs/react';
import { Bell, Download } from 'lucide-react';
import { useEffect, useState } from 'react';
import DarkDialog from '@/components/mp/dark-dialog';
import {
    brandFilledClassName,
    brandOutlineClassName,
} from '@/components/mp/page-bits';
import InstallSteps from '@/components/pwa/install-steps';
import { enablePush, pushState } from '@/lib/push';
import type { PushState } from '@/lib/push';
import { installApp, onOpenAppPrompt, useInstallMethod } from '@/lib/pwa';
import { cn } from '@/lib/utils';

/**
 * "Installa l'app" (and, logged in, "Attiva le notifiche") as a popup, for
 * guests and every role but the admins. It opens by itself a few seconds
 * after a page, at most once every DISMISS_DAYS on this browser; the menu and
 * the settings open it any time (openAppPrompt in lib/pwa.ts).
 *
 * It sits next to the app like the cookie banner (lib/inertia-config.tsx), so
 * usePage() isn't available: the page comes from each navigation.
 */

const STORAGE_KEY = 'pwa-prompt:until';
const DAY = 24 * 60 * 60 * 1000;
const DISMISS_DAYS = 3;
/** "L'ho già aggiunta" on Safari: the browser can't tell, we trust the user. */
const DONE_DAYS = 90;
const OPEN_DELAY_MS = 4000;

function snoozedUntil(): number {
    try {
        return Number(window.localStorage.getItem(STORAGE_KEY) ?? 0);
    } catch {
        return 0;
    }
}

function snooze(days: number): void {
    try {
        window.localStorage.setItem(
            STORAGE_KEY,
            String(Date.now() + days * DAY),
        );
    } catch {
        // Private mode: the popup simply comes back next time.
    }
}

/** Pages where a popup would be in the way: sign-in, onboarding, admin. */
function quietPage(component: string): boolean {
    return (
        component.startsWith('auth/') ||
        component.startsWith('onboarding/') ||
        component.startsWith('dev/') ||
        component.startsWith('admin/') ||
        component === 'client/booking-sent'
    );
}

export default function AppPrompt({
    initialPage,
}: {
    initialPage: Page<SharedPageProps>;
}) {
    const [page, setPage] = useState(initialPage);
    const [open, setOpen] = useState(false);
    const [push, setPush] = useState<PushState | null>(null);
    const [processing, setProcessing] = useState(false);
    const [failed, setFailed] = useState(false);
    const method = useInstallMethod();

    useEffect(
        () => router.on('navigate', (event) => setPage(event.detail.page)),
        [],
    );

    const user = page.props.auth?.user ?? null;
    const role = user?.role;
    const publicKey = page.props.vapidPublicKey;
    const loggedIn = user !== null && role !== 'admin';

    // The push of this device, only for who can receive them.
    useEffect(() => {
        if (!loggedIn) {
            setPush(null);

            return;
        }

        let active = true;
        pushState(publicKey)
            .then((state) => active && setPush(state))
            .catch(() => active && setPush('unsupported'));

        return () => {
            active = false;
        };
    }, [loggedIn, publicKey]);

    const offerPush = loggedIn && push === 'off';
    const hasSomething = method !== null || offerPush;

    // By itself: after the cookie banner, on a quiet page, not snoozed.
    useEffect(() => {
        if (
            open ||
            !hasSomething ||
            role === 'admin' ||
            page.props.cookieConsent === null ||
            quietPage(page.component) ||
            snoozedUntil() > Date.now()
        ) {
            return;
        }

        const timer = window.setTimeout(() => setOpen(true), OPEN_DELAY_MS);

        return () => window.clearTimeout(timer);
    }, [open, hasSomething, role, page]);

    useEffect(() => onOpenAppPrompt(() => setOpen(true)), []);

    const close = (days = DISMISS_DAYS) => {
        snooze(days);
        setOpen(false);
    };

    const install = async () => {
        if (await installApp()) {
            // Installed: the notifications are offered by the app itself.
            close(DONE_DAYS);
        }
    };

    const turnOnPush = async () => {
        if (publicKey === null) {
            return;
        }

        setProcessing(true);
        setFailed(false);

        try {
            const state = await enablePush(publicKey);
            setPush(state);

            if (state === 'on') {
                close(DONE_DAYS);
            }
        } catch {
            setFailed(true);
        } finally {
            setProcessing(false);
        }
    };

    // Opened from the menu with nothing left to do (e.g. installed meanwhile).
    if (!hasSomething) {
        return null;
    }

    const installing = method !== null;
    const title = installing ? 'Scarica l’app' : 'Attiva le notifiche';
    const description = installing
        ? undefined
        : role === 'client'
          ? 'Conferme, cambi di orario e promemoria appena succedono.'
          : 'Nuove richieste e messaggi importanti appena arrivano.';

    const primaryClassName = cn(brandFilledClassName, 'w-full gap-2');

    return (
        <DarkDialog
            open={open}
            onOpenChange={(next) => (next ? setOpen(true) : close())}
            title={title}
            description={description}
            hero={installing ? <AppIcon /> : <BellIcon />}
        >
            {(method === 'ios' || method === 'mac-safari') && (
                <section className="flex flex-col gap-2">
                    <h3 className="text-[15px] leading-5 font-semibold tracking-[-0.23px]">
                        Ci vogliono 10 secondi
                    </h3>
                    <div className="text-[15px] leading-5 tracking-[-0.23px] text-muted-foreground [&_strong]:text-foreground">
                        <InstallSteps
                            method={method}
                            withNotifications={loggedIn && method === 'ios'}
                            numbered
                        />
                    </div>
                </section>
            )}

            {failed && (
                <p role="alert" className="text-[15px] text-destructive">
                    Non siamo riusciti ad attivarle. Riprova tra poco.
                </p>
            )}

            <div className="flex flex-col gap-3 md:gap-2.5">
                {method === 'prompt' && (
                    <button
                        type="button"
                        onClick={() => void install()}
                        className={primaryClassName}
                    >
                        <Download aria-hidden="true" className="size-5" />
                        Installa l’app
                    </button>
                )}
                {(method === 'ios' || method === 'mac-safari') && (
                    <button
                        type="button"
                        onClick={() => close(DONE_DAYS)}
                        className={primaryClassName}
                    >
                        L’ho aggiunta
                    </button>
                )}
                {offerPush && (
                    <button
                        type="button"
                        disabled={processing}
                        onClick={() => void turnOnPush()}
                        className={
                            installing
                                ? cn(brandOutlineClassName, 'h-14 w-full gap-2')
                                : primaryClassName
                        }
                    >
                        <Bell aria-hidden="true" className="size-5" />
                        {installing
                            ? 'Attiva solo le notifiche'
                            : 'Attiva le notifiche'}
                    </button>
                )}
                <button
                    type="button"
                    onClick={() => close()}
                    className="flex h-12 items-center justify-center self-center rounded-full px-5 text-[17px] font-semibold tracking-[-0.43px] text-foreground outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50"
                >
                    Magari più tardi
                </button>
            </div>
        </DarkDialog>
    );
}

/** The icon of the app, big, over the title (as on the home screen). */
function AppIcon() {
    return (
        <img
            src="/icons/icon-192.png"
            alt=""
            width={96}
            height={96}
            className="size-22 rounded-[24px] shadow-[0_0_0_1px_rgba(255,255,255,0.08),0_12px_40px_-8px_color-mix(in_oklab,var(--brand)_45%,transparent)]"
        />
    );
}

/** Only "Attiva le notifiche": a turquoise bell in place of the app icon. */
function BellIcon() {
    return (
        <span
            aria-hidden="true"
            className="flex size-22 items-center justify-center rounded-[24px] bg-brand/14 text-brand shadow-[inset_0_0_0_1.5px_var(--brand)]"
        >
            <Bell className="size-11" strokeWidth={1.75} />
        </span>
    );
}
