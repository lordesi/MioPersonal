import * as DialogPrimitive from '@radix-ui/react-dialog';
import { Link } from '@inertiajs/react';
import { darkLinkClassName } from '@/components/mp/dark-dialog';
import { cookies } from '@/routes/legal';

type CookieBannerProps = {
    /** "Accetta tutti": saves the choice right away. */
    onAccept: () => void;
    /** "Gestisci le preferenze" and "Solo quelli necessari": open "La tua privacy". */
    onManage: () => void;
    disabled?: boolean;
    /**
     * False on the legal pages: the banner stays, but the page behind it can
     * be read (the "Cookie policy" link of the banner leads there).
     */
    blocking?: boolean;
};

const policyLinkClassName =
    'font-semibold text-brand underline underline-offset-3 outline-none hover:text-[#7fe6e7] focus-visible:ring-[3px] focus-visible:ring-ring/50 md:no-underline md:hover:underline';

/**
 * Shown on every page until a choice is made, over the page (lightly
 * dimmed, still visible): it can't be closed with Esc or a tap outside, only
 * with a choice (on the legal pages the page stays usable, see `blocking`).
 * "Accetta tutti" saves at once; "Solo quelli necessari" opens "La tua
 * privacy", where "Salva preferenze" saves. A compact sheet on phones, a
 * wide bar at the bottom on desktop.
 */
export default function CookieBanner({
    onAccept,
    onManage,
    disabled,
    blocking = true,
}: CookieBannerProps) {
    return (
        <DialogPrimitive.Root open modal={blocking}>
            <DialogPrimitive.Portal>
                {/* A light veil, no blur: the site stays visible behind. */}
                <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/20 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
                <DialogPrimitive.Content
                    aria-describedby="cookie-banner-text"
                    onEscapeKeyDown={(event) => event.preventDefault()}
                    onInteractOutside={(event) => event.preventDefault()}
                    // No field to focus: the dialog itself, not the first link.
                    onOpenAutoFocus={(event) => {
                        event.preventDefault();
                        (event.currentTarget as HTMLElement | null)?.focus();
                    }}
                    className="theme-dark fixed inset-x-0 bottom-0 z-50 flex max-h-[70dvh] flex-col gap-4 overflow-y-auto rounded-t-[28px] border border-b-0 border-border bg-background px-5 pt-5 pb-[max(1rem,env(safe-area-inset-bottom))] text-foreground shadow-[0_16px_48px_-8px_rgba(0,0,0,0.75)] outline-none data-[state=open]:animate-in data-[state=open]:slide-in-from-bottom md:inset-x-6 md:bottom-6 md:mx-auto md:max-h-[92dvh] md:max-w-300 md:flex-row md:items-center md:gap-12 md:rounded-[26px] md:border-b md:border-white/10 md:px-10 md:py-8"
                >
                    <div className="flex min-w-0 flex-1 flex-col gap-1.5 md:gap-3">
                        <DialogPrimitive.Title className="text-[18px] leading-6 font-bold tracking-[-0.26px] md:text-[28px] md:leading-[1.12] md:font-light md:tracking-[-0.035em]">
                            Migliora la tua{' '}
                            <strong className="font-bold">esperienza</strong>
                        </DialogPrimitive.Title>
                        <p
                            id="cookie-banner-text"
                            className="text-[14px] leading-5 tracking-[-0.15px] text-muted-foreground md:max-w-170 md:text-[15px] md:tracking-normal"
                        >
                            {/* Phones: one short sentence. */}
                            <span className="md:hidden">
                                Usiamo solo i cookie necessari al funzionamento
                                del sito. Leggi la{' '}
                                <Link
                                    href={cookies.url()}
                                    className={policyLinkClassName}
                                >
                                    Cookie policy
                                </Link>
                                .
                            </span>
                            <span className="hidden md:inline">
                                Usiamo solo i cookie necessari per far
                                funzionare il sito: mantengono l’accesso,
                                proteggono i moduli e ricordano le tue
                                preferenze. Non si possono disattivare. Per
                                saperne di più leggi la{' '}
                                <Link
                                    href={cookies.url()}
                                    className={policyLinkClassName}
                                >
                                    Cookie policy di MioPersonal
                                </Link>
                                .
                            </span>
                        </p>
                        <button
                            type="button"
                            onClick={onManage}
                            disabled={disabled}
                            className={`${darkLinkClassName} hidden self-start md:flex`}
                        >
                            Gestisci le preferenze
                        </button>
                    </div>

                    <div className="flex flex-col gap-2 md:w-75 md:shrink-0 md:gap-2.5">
                        <button
                            type="button"
                            onClick={onAccept}
                            disabled={disabled}
                            className="flex h-12 items-center justify-center gap-2 rounded-full bg-brand text-[16px] font-semibold tracking-[-0.31px] text-black outline-none hover:bg-brand-hover focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-60 md:h-14 md:text-[17px] md:tracking-[-0.43px]"
                        >
                            Accetta tutti
                        </button>
                        <button
                            type="button"
                            onClick={onManage}
                            disabled={disabled}
                            className="flex h-12 items-center justify-center rounded-full border border-field text-[16px] font-semibold tracking-[-0.31px] outline-none hover:bg-foreground/6 focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-60 md:h-14 md:text-[17px] md:tracking-[-0.43px]"
                        >
                            Solo quelli necessari
                        </button>
                    </div>
                </DialogPrimitive.Content>
            </DialogPrimitive.Portal>
        </DialogPrimitive.Root>
    );
}
