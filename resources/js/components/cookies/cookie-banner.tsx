import * as DialogPrimitive from '@radix-ui/react-dialog';
import { Link } from '@inertiajs/react';
import { darkLinkClassName } from '@/components/mp/dark-dialog';
import { cookies } from '@/routes/legal';

type CookieBannerProps = {
    /** "Accetta tutti": every optional category, saved right away. */
    onAcceptAll: () => void;
    /** "Rifiuta tutti": only the technical cookies, saved right away. */
    onRefuseAll: () => void;
    /** "Personalizza": opens "La tua privacy", category by category. */
    onManage: () => void;
    disabled?: boolean;
};

const policyLinkClassName =
    'font-semibold text-brand underline underline-offset-3 outline-none hover:text-[#7fe6e7] focus-visible:ring-[3px] focus-visible:ring-ring/50 md:no-underline md:hover:underline';

/**
 * "Accetta tutti" and "Rifiuta tutti" look the same, side by side: refusing
 * is as easy as accepting, as the Garante's guidelines ask.
 */
const choiceButtonClassName =
    'flex h-12 flex-1 items-center justify-center rounded-full border border-field text-[16px] font-semibold tracking-[-0.31px] outline-none hover:bg-foreground/6 focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-60 md:h-14 md:text-[17px] md:tracking-[-0.43px]';

/**
 * Shown on every page until a choice is made, at the bottom of the page,
 * which stays usable behind it (scroll, taps, links): not modal, no veil.
 * Until then only the technical cookies are on (lib/cookie-consent.ts).
 * It can't be closed with Esc or a tap outside, only with a choice:
 * "Accetta tutti", "Rifiuta tutti" or "Personalizza". A compact sheet on
 * phones, a wide bar at the bottom on desktop.
 */
export default function CookieBanner({
    onAcceptAll,
    onRefuseAll,
    onManage,
    disabled,
}: CookieBannerProps) {
    return (
        <DialogPrimitive.Root open modal={false}>
            <DialogPrimitive.Portal>
                <DialogPrimitive.Content
                    aria-describedby="cookie-banner-text"
                    onEscapeKeyDown={(event) => event.preventDefault()}
                    onInteractOutside={(event) => event.preventDefault()}
                    // The page stays usable: focus stays where it is.
                    onOpenAutoFocus={(event) => event.preventDefault()}
                    className="theme-dark fixed inset-x-0 bottom-0 z-50 flex max-h-[70dvh] flex-col gap-4 overflow-y-auto rounded-t-[28px] border border-b-0 border-border bg-background px-5 pt-5 pb-[max(1rem,env(safe-area-inset-bottom))] text-foreground shadow-[0_16px_48px_-8px_rgba(0,0,0,0.75)] outline-none data-[state=open]:animate-in data-[state=open]:slide-in-from-bottom md:inset-x-6 md:bottom-6 md:mx-auto md:max-h-[92dvh] md:max-w-300 md:flex-row md:items-center md:gap-12 md:rounded-[26px] md:border-b md:border-white/10 md:px-10 md:py-8"
                >
                    <div className="flex min-w-0 flex-1 flex-col gap-1.5 md:gap-3">
                        <DialogPrimitive.Title className="text-[18px] leading-6 font-bold tracking-[-0.26px] md:text-[28px] md:leading-[1.12] md:font-light md:tracking-[-0.035em]">
                            I cookie li scegli{' '}
                            <strong className="font-bold">tu</strong>
                        </DialogPrimitive.Title>
                        <p
                            id="cookie-banner-text"
                            className="text-[14px] leading-5 tracking-[-0.15px] text-muted-foreground md:max-w-170 md:text-[15px] md:tracking-normal"
                        >
                            {/* Phones: two short sentences. */}
                            <span className="md:hidden">
                                Usiamo i cookie tecnici, necessari al sito, e,
                                solo se accetti, statistiche anonime sulle
                                visite. Cambi idea quando vuoi. Leggi la{' '}
                                <Link
                                    href={cookies.url()}
                                    className={policyLinkClassName}
                                >
                                    Cookie policy
                                </Link>
                                .
                            </span>
                            <span className="hidden md:inline">
                                Usiamo i cookie tecnici, necessari per far
                                funzionare il sito. Solo se accetti usiamo anche
                                strumenti di statistica, per contare in forma
                                aggregata le visite e chi apre i profili dei
                                trainer: niente pubblicità né profilazione. Puoi
                                cambiare idea quando vuoi da «Impostazioni
                                cookie», in fondo a ogni pagina. Dettagli nella{' '}
                                <Link
                                    href={cookies.url()}
                                    className={policyLinkClassName}
                                >
                                    Cookie policy di MioPersonal
                                </Link>
                                .
                            </span>
                        </p>
                    </div>

                    <div className="flex flex-col gap-2 md:w-90 md:shrink-0 md:gap-2.5">
                        <div className="flex gap-2 md:gap-2.5">
                            <button
                                type="button"
                                onClick={onRefuseAll}
                                disabled={disabled}
                                className={choiceButtonClassName}
                            >
                                Rifiuta tutti
                            </button>
                            <button
                                type="button"
                                onClick={onAcceptAll}
                                disabled={disabled}
                                className={choiceButtonClassName}
                            >
                                Accetta tutti
                            </button>
                        </div>
                        <button
                            type="button"
                            onClick={onManage}
                            disabled={disabled}
                            className={`${darkLinkClassName} justify-center self-center`}
                        >
                            Personalizza
                        </button>
                    </div>
                </DialogPrimitive.Content>
            </DialogPrimitive.Portal>
        </DialogPrimitive.Root>
    );
}
