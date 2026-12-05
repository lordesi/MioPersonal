import { Link } from '@inertiajs/react';
import { ChartColumn, Lock } from 'lucide-react';
import { useEffect, useState } from 'react';
import DarkDialog, {
    DarkDialogBody,
    DarkDialogFooter,
    darkSecondaryButtonClassName,
} from '@/components/mp/dark-dialog';
import { Switch } from '@/components/ui/switch';
import { cookieCategories, cookiesOf } from '@/lib/cookie-catalog';
import type { CookieConsent } from '@/lib/cookie-consent';
import { acceptAll, refuseAll } from '@/lib/cookie-consent';
import { cn } from '@/lib/utils';
import { cookies as cookiePolicy } from '@/routes/legal';

type CookiePreferencesDialogProps = {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    /** The saved choice, null before the first one: nothing optional is pre-selected. */
    consent: CookieConsent | null;
    onSave: (choice: CookieConsent) => void;
    disabled?: boolean;
};

/** "Categorie", "Cookie usati": plain on phones, small capitals on desktop. */
const sectionTitleClassName =
    'text-[15px] leading-5 font-semibold tracking-[-0.23px] md:text-xs md:leading-4 md:tracking-[0.6px] md:text-muted-foreground md:uppercase';

const icons = { necessary: Lock, analytics: ChartColumn };

/**
 * "La tua privacy": a switch per category, with its cookies under it. The
 * technical ones are locked on; the others start off until accepted.
 * "Rifiuta tutti", "Accetta tutti" and "Salva le mie scelte" save. The X
 * goes back to the banner when no choice was made yet.
 */
export default function CookiePreferencesDialog({
    open,
    onOpenChange,
    consent,
    onSave,
    disabled,
}: CookiePreferencesDialogProps) {
    const [choice, setChoice] = useState<CookieConsent>(consent ?? refuseAll);

    // Every time it opens: the choice saved, not the switches left half-way.
    useEffect(() => {
        if (open) {
            setChoice(consent ?? refuseAll);
        }
    }, [open, consent]);

    return (
        <DarkDialog
            open={open}
            onOpenChange={onOpenChange}
            title={
                <>
                    La tua <strong className="font-bold">privacy</strong>
                </>
            }
            closeLabel="Chiudi le preferenze"
            scrolling
            className="max-md:top-11 md:max-h-[min(852px,calc(100dvh-3rem))] md:max-w-170"
        >
            <DarkDialogBody>
                <div className="flex flex-col gap-3 text-[15px] leading-5 tracking-[-0.23px] text-muted-foreground md:tracking-normal">
                    <p>
                        Scegli quali cookie e strumenti attivare. Quelli tecnici
                        servono al sito e restano sempre attivi; gli altri li
                        usiamo solo se li accendi tu, e puoi spegnerli quando
                        vuoi da «Impostazioni cookie».
                    </p>
                    <p>
                        Per sapere cosa raccoglie ogni cookie e chi ne è
                        responsabile, leggi la{' '}
                        <Link
                            href={cookiePolicy.url()}
                            className="font-semibold text-brand underline underline-offset-3 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 md:no-underline md:hover:underline"
                            onClick={() => onOpenChange(false)}
                        >
                            Cookie policy di MioPersonal
                        </Link>
                        .
                    </p>
                </div>

                {cookieCategories.map((category) => {
                    const Icon = icons[category.id];
                    const checked =
                        category.required ||
                        choice[category.id as keyof CookieConsent];
                    const titleId = `cookie-category-${category.id}`;

                    return (
                        <section
                            key={category.id}
                            aria-labelledby={titleId}
                            className="flex flex-col gap-3"
                        >
                            <div
                                className={cn(
                                    'flex items-center gap-3 rounded-[20px] bg-[#141414] px-4 py-3.5 md:min-h-16 md:rounded-[14px] md:bg-transparent md:px-4.5 md:py-2.5',
                                    checked
                                        ? 'shadow-[inset_0_0_0_1.5px_var(--brand)] md:shadow-[inset_0_0_0_1px_var(--brand)]'
                                        : 'shadow-[inset_0_0_0_1px_var(--border)]',
                                )}
                            >
                                <span
                                    aria-hidden="true"
                                    className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand md:size-5 md:bg-transparent"
                                >
                                    <Icon className="size-5" />
                                </span>
                                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                                    <h3
                                        id={titleId}
                                        className="text-[17px] leading-5.5 font-semibold tracking-[-0.43px] md:text-[15px] md:leading-5 md:tracking-[-0.23px]"
                                    >
                                        {category.title}
                                    </h3>
                                    <span className="text-[13px] leading-4.5 text-muted-foreground">
                                        {category.required
                                            ? 'Sempre attivi'
                                            : checked
                                              ? 'Attivi'
                                              : 'Disattivati'}
                                    </span>
                                </div>
                                <Switch
                                    checked={checked}
                                    disabled={category.required || disabled}
                                    onCheckedChange={(value) =>
                                        setChoice((current) => ({
                                            ...current,
                                            [category.id]: value,
                                        }))
                                    }
                                    aria-label={
                                        category.required
                                            ? `${category.title}, sempre attivi`
                                            : category.title
                                    }
                                    className="disabled:opacity-100"
                                />
                            </div>
                            <p className="text-[13px] leading-4.5 tracking-[-0.08px] text-muted-foreground md:tracking-normal">
                                {category.description}
                            </p>

                            <h4 className={sectionTitleClassName}>
                                Cookie e strumenti usati
                            </h4>
                            {/* Phones: one list with lines; desktop: two columns of cards. */}
                            <ul className="flex flex-col rounded-[20px] bg-[#141414] px-4 shadow-[inset_0_0_0_1px_var(--border)] md:grid md:grid-cols-2 md:gap-3 md:rounded-none md:bg-transparent md:px-0 md:shadow-none">
                                {cookiesOf(category.id).map((cookie) => (
                                    <li
                                        key={cookie.name}
                                        className="flex min-h-13 flex-col justify-center gap-0.5 border-t border-separator py-2 first:border-t-0 md:min-h-16 md:rounded-[14px] md:border-t-0 md:px-4.5 md:py-2.5 md:shadow-[inset_0_0_0_1px_var(--border)]"
                                    >
                                        <span className="font-mono text-[13px] leading-4.5 break-all text-foreground">
                                            {cookie.name}
                                        </span>
                                        <span className="text-[13px] leading-4.5 text-muted-foreground">
                                            {cookie.provider} · {cookie.kind} ·{' '}
                                            {cookie.duration}
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        </section>
                    );
                })}
            </DarkDialogBody>

            <DarkDialogFooter className="gap-2 md:items-center md:gap-3">
                <button
                    type="button"
                    onClick={() => onSave(refuseAll)}
                    disabled={disabled}
                    className={darkSecondaryButtonClassName}
                >
                    Rifiuta tutti
                </button>
                <button
                    type="button"
                    onClick={() => onSave(acceptAll)}
                    disabled={disabled}
                    className={darkSecondaryButtonClassName}
                >
                    Accetta tutti
                </button>
                <button
                    type="button"
                    onClick={() => onSave(choice)}
                    disabled={disabled}
                    className="flex h-14 w-full items-center justify-center gap-2 rounded-full bg-brand text-[17px] font-semibold tracking-[-0.43px] text-black outline-none hover:bg-brand-hover focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-60 md:w-auto md:min-w-60 md:px-8"
                >
                    Salva le mie scelte
                </button>
            </DarkDialogFooter>
        </DarkDialog>
    );
}
