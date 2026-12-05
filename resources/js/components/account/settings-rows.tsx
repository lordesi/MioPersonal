import { usePage } from '@inertiajs/react';
import { ChevronRight } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { SettingInfoRow } from '@/components/account/setting-switch';
import { AreaRowGroup, areaButtonClassName } from '@/components/mp/area-bits';
import { openCookieSettings } from '@/lib/cookie-consent';
import { cn } from '@/lib/utils';
import { cookies, privacy, terms } from '@/routes/legal';

/** "Chiudi il profilo", "Elimina account": the red rows at the end of the list. */
export function DangerRow({
    title,
    icon: Icon,
    hint,
    onClick,
    active = false,
}: {
    title: string;
    icon: LucideIcon;
    hint?: string;
    onClick: () => void;
    /** The page open next to the list (wide screens). */
    active?: boolean;
}) {
    return (
        <button
            type="button"
            onClick={onClick}
            aria-current={active ? 'page' : undefined}
            className="flex min-h-16 w-full items-center gap-3.5 border-b border-separator py-2.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset [@media(hover:hover)]:hover:bg-white/3"
        >
            <span
                aria-hidden="true"
                className={cn(
                    'flex size-10 shrink-0 items-center justify-center rounded-xl text-[#ff7a7a]',
                    active ? 'bg-[#ff7a7a]/15' : 'bg-secondary',
                )}
            >
                <Icon className="size-5" />
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-[17px] leading-5.5 font-semibold text-[#ff7a7a]">
                    {title}
                </span>
                {hint && (
                    <span className="text-[15px] leading-5 text-muted-foreground">
                        {hint}
                    </span>
                )}
            </span>
            <ChevronRight
                aria-hidden="true"
                className="size-5 shrink-0 text-muted-foreground"
            />
        </button>
    );
}

/** "Privacy e dati": the statistics (the cookie choices) and the documents. */
export function PrivacyPage() {
    const { cookieConsent } = usePage().props;
    const cookieChoice =
        cookieConsent === null
            ? 'Nessuna scelta: solo quelli tecnici'
            : cookieConsent.analytics
              ? 'Tecnici e statistiche'
              : 'Solo quelli tecnici';
    const documents = [
        { title: 'Informativa privacy', href: privacy.url() },
        { title: 'Cookie policy', href: cookies.url() },
        { title: 'Termini e condizioni', href: terms.url() },
    ];

    return (
        <div className="flex flex-col gap-8">
            <AreaRowGroup title="I tuoi dati">
                <SettingInfoRow
                    label="Cookie"
                    value={cookieChoice}
                    action={
                        <button
                            type="button"
                            onClick={openCookieSettings}
                            className={areaButtonClassName('outline', 'sm')}
                        >
                            Gestisci
                        </button>
                    }
                />
            </AreaRowGroup>

            <AreaRowGroup title="Documenti">
                {documents.map((document) => (
                    <a
                        key={document.href}
                        href={document.href}
                        className="flex min-h-16 items-center gap-3.5 border-b border-separator py-2.5 text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset [@media(hover:hover)]:hover:bg-white/3"
                    >
                        <span className="min-w-0 flex-1 text-[17px] leading-5.5 font-semibold">
                            {document.title}
                        </span>
                        <ChevronRight
                            aria-hidden="true"
                            className="size-5 shrink-0 text-muted-foreground"
                        />
                    </a>
                ))}
            </AreaRowGroup>
        </div>
    );
}
