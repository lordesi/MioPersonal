import { Link } from '@inertiajs/react';
import { Calendar, Check, Repeat, MessageCircle, Phone, X } from 'lucide-react';
import { useId, useState } from 'react';
import type { MouseEvent } from 'react';
import ClientSeries, {
    SeriesDialog,
} from '@/components/trainer/area/client-series';
import ClientData from '@/components/trainer/clients/client-data';
import ClientNotes from '@/components/trainer/clients/client-notes';
import ClientSummary from '@/components/trainer/clients/client-summary';
import { sinceOf } from '@/components/trainer/clients/labels';
import SharedNote from '@/components/trainer/clients/shared-note';
import type { PopoverAnchor } from '@/components/trainer/session/panel-shell';
import PackageProgress from '@/components/trainer/package-progress';
import { Initials, StatusChip } from '@/components/trainer/ui/bits';
import CallAction from '@/components/trainer/ui/call-action';
import PillTabs from '@/components/trainer/ui/pill-tabs';
import SessionNote from '@/components/trainer/ui/session-note';
import {
    greyPillButtonClassName,
    greyRowClassName,
    noteClassName,
    pressableRowClassName,
    sectionTitleClassName,
} from '@/components/trainer/ui/styles';
import { romeParts } from '@/lib/calendar';
import {
    formatDayMonthShort,
    formatDayRelative,
    formatTime,
    formatWeekdayShort,
} from '@/lib/format';
import { cn } from '@/lib/utils';
import { whatsAppUrl } from '@/lib/whatsapp';
import { calendar } from '@/routes/trainer';
import type { SeriesService, TrainerClient } from '@/types';

type Tab = 'sedute' | 'dati' | 'note';

const TABS = [
    { value: 'sedute', label: 'Sedute' },
    { value: 'dati', label: 'Dati' },
    { value: 'note', label: 'Note' },
] as const satisfies readonly { value: Tab; label: string }[];

type ClientDetailProps = {
    client: TrainerClient;
    seriesServices: SeriesService[];
    onChat: () => void;
    /** "Prenota": null when the trainer can't add sessions yet. */
    onBook: (() => void) | null;
    /** Phones: bigger avatar and buttons. */
    size: 'lg' | 'sm';
};

/**
 * The card of a client: who, the quick actions (Scrivi, Chiama only with a
 * number, Prenota, Rendi fissa), the package in use and the fixed weekly
 * sessions, the numbers and
 * three tabs drawn like "Disponibilità". "Sedute": in programma and
 * svolte. "Dati": contacts, goal, "Sul cliente".
 * "Note": the note for the client and the private notes.
 */
export default function ClientDetail({
    client,
    seriesServices,
    onChat,
    onBook,
    size,
}: ClientDetailProps) {
    const [tab, setTab] = useState<Tab>('sedute');
    const [seriesOpen, setSeriesOpen] = useState(false);
    // On desktop the panel opens under "Rendi fissa".
    const [seriesAnchor, setSeriesAnchor] = useState<PopoverAnchor | null>(
        null,
    );
    const panelId = useId();
    const titleId = useId();
    const large = size === 'lg';
    const phone = client.contacts.phone;

    const actions = [
        {
            label: 'Scrivi',
            icon: MessageCircle,
            onClick: client.registered ? onChat : undefined,
            href:
                !client.registered && phone
                    ? whatsAppUrl(phone, `Ciao ${client.name.split(' ')[0]}!`)
                    : undefined,
            disabled: !client.registered && !phone,
        },
        // Without a number there is nothing to call: no button.
        ...(phone
            ? [
                  {
                      label: 'Chiama',
                      icon: Phone,
                      call: phone,
                  },
              ]
            : []),
        {
            label: 'Prenota',
            icon: Calendar,
            onClick: onBook ?? undefined,
            disabled: onBook === null,
            primary: true,
        },
        {
            label: 'Rendi fissa',
            icon: Repeat,
            onClick: (event: MouseEvent<HTMLButtonElement>) => {
                setSeriesAnchor({
                    rect: event.currentTarget.getBoundingClientRect(),
                    placement: 'below',
                });
                setSeriesOpen(true);
            },
        },
    ];

    return (
        <section aria-labelledby={titleId} className="flex flex-col gap-6">
            <header className="flex items-center gap-4">
                <Initials
                    name={client.name}
                    src={client.avatar}
                    size={large ? 72 : 64}
                />
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <h2
                        id={titleId}
                        className={cn(
                            'font-bold',
                            large
                                ? 'text-[28px] leading-8.5'
                                : 'text-[22px] leading-7',
                        )}
                    >
                        {client.name}
                    </h2>
                    <span className="text-[15px] text-muted-foreground">
                        {sinceOf(client)}
                    </span>
                </div>
            </header>

            <div
                className={cn(
                    'grid gap-2',
                    actions.length === 4 ? 'grid-cols-4' : 'grid-cols-3',
                )}
            >
                {actions.map((action) => {
                    const className = cn(
                        'flex h-16 flex-col items-center justify-center gap-1 rounded-[18px] text-[13px] font-semibold outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-disabled:pointer-events-none aria-disabled:opacity-40',
                        action.primary
                            ? 'bg-brand text-[#0a0a0a]'
                            : 'bg-card text-foreground hover:bg-[#232323]',
                    );
                    const content = (
                        <>
                            <action.icon
                                aria-hidden="true"
                                className="size-4.5"
                            />
                            {action.label}
                        </>
                    );

                    if (action.call) {
                        return (
                            <CallAction
                                key={action.label}
                                phone={action.call}
                                name={client.name}
                                className={className}
                            >
                                {(label) => (
                                    <>
                                        <action.icon
                                            aria-hidden="true"
                                            className="size-4.5"
                                        />
                                        {label}
                                    </>
                                )}
                            </CallAction>
                        );
                    }

                    if (action.href) {
                        return (
                            <a
                                key={action.label}
                                href={action.href}
                                target={
                                    action.href.startsWith('http')
                                        ? '_blank'
                                        : undefined
                                }
                                rel="noopener noreferrer"
                                className={className}
                            >
                                {content}
                            </a>
                        );
                    }

                    return (
                        <button
                            key={action.label}
                            type="button"
                            onClick={action.onClick}
                            aria-disabled={action.disabled || undefined}
                            disabled={action.disabled}
                            className={className}
                        >
                            {content}
                        </button>
                    );
                })}
            </div>

            {client.package && (
                <div
                    className={cn(
                        greyRowClassName,
                        'flex flex-col gap-2.5 px-4 py-3.5',
                    )}
                >
                    <div className="flex items-baseline justify-between gap-3">
                        <span className="flex min-w-0 flex-col">
                            <span className="text-[13px] text-muted-foreground">
                                Pacchetto
                            </span>
                            <span className="truncate text-[17px] font-semibold">
                                {client.package.name}
                            </span>
                        </span>
                        <span className="shrink-0 text-[15px] font-bold tabular-nums">
                            {client.package.done} di {client.package.total}{' '}
                            svolte
                        </span>
                    </div>
                    <PackageProgress
                        done={client.package.done}
                        total={client.package.total}
                        tone="dark"
                    />
                </div>
            )}

            <ClientSeries client={client} />

            <ClientSummary client={client} />

            <PillTabs
                options={TABS}
                value={tab}
                onChange={setTab}
                label="Sezioni della scheda"
                controls={() => panelId}
            />

            <div id={panelId} role="tabpanel" className="flex flex-col gap-9">
                {tab === 'sedute' && (
                    <Sessions client={client} onBook={onBook} />
                )}
                {tab === 'dati' && <ClientData client={client} />}
                {tab === 'note' && (
                    <>
                        {client.registered && <SharedNote client={client} />}
                        <ClientNotes client={client} />
                    </>
                )}
            </div>

            <SeriesDialog
                client={client}
                services={seriesServices}
                open={seriesOpen}
                onOpenChange={setSeriesOpen}
                anchor={seriesAnchor}
            />
        </section>
    );
}

/** "In programma" and "Svolte". */
function Sessions({
    client,
    onBook,
}: {
    client: TrainerClient;
    onBook: (() => void) | null;
}) {
    const firstName = client.name.split(' ')[0];

    return (
        <>
            <section className="flex flex-col gap-3">
                <h3 className={sectionTitleClassName}>In programma</h3>
                {client.upcoming.length === 0 ? (
                    <>
                        <p className={noteClassName}>
                            Nessuna seduta in programma con {firstName}.
                        </p>
                        {onBook && (
                            <button
                                type="button"
                                onClick={onBook}
                                className={greyPillButtonClassName}
                            >
                                + Prenota una seduta
                            </button>
                        )}
                    </>
                ) : (
                    <ul className="flex flex-col gap-2">
                        {client.upcoming.map((session, index) => {
                            const day = romeParts(session.start).date;
                            const first = index === 0;

                            return (
                                <li key={session.id}>
                                    <Link
                                        href={calendar.url({
                                            query: {
                                                vista: 'giorno',
                                                giorno: day,
                                            },
                                        })}
                                        className={cn(
                                            greyRowClassName,
                                            'flex min-h-15 items-center gap-3 py-3 pr-3 pl-4',
                                            pressableRowClassName,
                                        )}
                                    >
                                        <span
                                            aria-hidden="true"
                                            className={cn(
                                                'w-0.75 self-stretch rounded-full',
                                                first
                                                    ? 'bg-brand'
                                                    : 'bg-[#3a3d42]',
                                            )}
                                        />
                                        <span className="flex min-w-0 flex-1 flex-col">
                                            <span className="text-[15px] font-semibold first-letter:uppercase">
                                                {formatDayRelative(
                                                    session.start,
                                                )}{' '}
                                                · {formatTime(session.start)}
                                            </span>
                                            <span className="truncate text-[13px] text-muted-foreground">
                                                {session.serviceName} ·{' '}
                                                {session.placeLabel}
                                            </span>
                                        </span>
                                        {session.proposedStart ? (
                                            <StatusChip tone="waiting">
                                                In attesa
                                            </StatusChip>
                                        ) : (
                                            first && (
                                                <StatusChip tone="brand">
                                                    {formatWeekdayShort(day)}{' '}
                                                    {formatDayMonthShort(day)}
                                                </StatusChip>
                                            )
                                        )}
                                    </Link>
                                </li>
                            );
                        })}
                    </ul>
                )}
            </section>

            {client.past.length > 0 && (
                <section className="flex flex-col gap-3">
                    <div className="flex flex-col gap-1">
                        <h3 className={sectionTitleClassName}>Svolte</h3>
                        <p className={noteClassName}>
                            {client.done} in totale
                            {client.missed > 0 &&
                                ` · ${client.missed} ${client.missed === 1 ? 'saltata' : 'saltate'}`}
                        </p>
                    </div>
                    <ul className="flex flex-col gap-2">
                        {client.past.map((session) => {
                            const day = romeParts(session.start).date;

                            return (
                                <li
                                    key={session.id}
                                    className={cn(
                                        greyRowClassName,
                                        'flex flex-col gap-2 py-3 pr-3 pl-4',
                                    )}
                                >
                                    <div className="flex items-center gap-3">
                                        <span
                                            className={cn(
                                                'flex size-6.5 shrink-0 items-center justify-center rounded-full',
                                                session.noShow
                                                    ? 'bg-[#1c1e21] text-muted-foreground'
                                                    : 'bg-brand/12 text-brand',
                                            )}
                                        >
                                            {session.noShow ? (
                                                <X
                                                    aria-label="Saltata"
                                                    className="size-3.25"
                                                    strokeWidth={2.5}
                                                />
                                            ) : (
                                                <Check
                                                    aria-label="Fatta"
                                                    className="size-3.25"
                                                    strokeWidth={2.5}
                                                />
                                            )}
                                        </span>
                                        <span className="flex min-w-0 flex-1 justify-between gap-2">
                                            <span className="text-[15px] font-semibold">
                                                {formatWeekdayShort(day)}{' '}
                                                {formatDayMonthShort(day)}
                                                {session.noShow && (
                                                    <span className="font-normal text-muted-foreground">
                                                        {' '}
                                                        · saltata
                                                    </span>
                                                )}
                                            </span>
                                            <span className="truncate text-[13px] text-muted-foreground">
                                                {
                                                    session.serviceName.split(
                                                        ' · ',
                                                    )[0]
                                                }
                                                {session.package &&
                                                    ` · ${session.package.position}/${session.package.total}`}
                                            </span>
                                        </span>
                                    </div>
                                    <SessionNote
                                        id={session.id}
                                        note={session.trainerNote}
                                        className="ml-9.5"
                                    />
                                </li>
                            );
                        })}
                    </ul>
                </section>
            )}
        </>
    );
}
