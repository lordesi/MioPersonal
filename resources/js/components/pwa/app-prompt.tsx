import type { Page, SharedPageProps } from '@inertiajs/core';
import { router } from '@inertiajs/react';
import { Bell } from 'lucide-react';
import { useEffect, useState } from 'react';
import DarkDialog from '@/components/mp/dark-dialog';
import { brandFilledClassName } from '@/components/mp/page-bits';
import { enablePush, pushState } from '@/lib/push';
import type { PushState } from '@/lib/push';
import { cn } from '@/lib/utils';

/**
 * "Attiva le notifiche" as a popup, for clients and trainers whose device
 * can receive them and hasn't yet. It opens by itself a few seconds after a
 * page, at most once every DISMISS_DAYS on this browser. The site never
 * offers to install the app.
 *
 * It sits next to the app like the cookie banner (lib/inertia-config.tsx), so
 * usePage() isn't available: the page comes from each navigation.
 */

const STORAGE_KEY = 'pwa-prompt:until';
const DAY = 24 * 60 * 60 * 1000;
const DISMISS_DAYS = 3;
/** Turned on: if they are turned off again later, ask again much later. */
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

    // By itself: after the cookie banner, on a quiet page, not snoozed.
    useEffect(() => {
        if (
            open ||
            !offerPush ||
            page.props.cookieConsent === null ||
            quietPage(page.component) ||
            snoozedUntil() > Date.now()
        ) {
            return;
        }

        const timer = window.setTimeout(() => setOpen(true), OPEN_DELAY_MS);

        return () => window.clearTimeout(timer);
    }, [open, offerPush, page]);

    const close = (days = DISMISS_DAYS) => {
        snooze(days);
        setOpen(false);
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

    if (!offerPush) {
        return null;
    }

    return (
        <DarkDialog
            open={open}
            onOpenChange={(next) => (next ? setOpen(true) : close())}
            title="Attiva le notifiche"
            description={
                role === 'client'
                    ? 'Conferme, cambi di orario e promemoria appena succedono.'
                    : 'Nuove richieste e messaggi importanti appena arrivano.'
            }
            hero={<BellIcon />}
        >
            {failed && (
                <p role="alert" className="text-[15px] text-destructive">
                    Non siamo riusciti ad attivarle. Riprova tra poco.
                </p>
            )}

            <div className="flex flex-col gap-3 md:gap-2.5">
                <button
                    type="button"
                    disabled={processing}
                    onClick={() => void turnOnPush()}
                    className={cn(brandFilledClassName, 'w-full gap-2')}
                >
                    <Bell aria-hidden="true" className="size-5" />
                    Attiva le notifiche
                </button>
                <button
                    type="button"
                    onClick={() => close()}
                    className="flex h-12 items-center justify-center self-center rounded-full px-5 text-[17px] font-semibold tracking-[-0.43px] text-foreground outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50"
                >
                    Non ora
                </button>
            </div>
        </DarkDialog>
    );
}

/** A turquoise bell over the title. */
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
