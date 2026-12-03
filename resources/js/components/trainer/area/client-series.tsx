import { router } from '@inertiajs/react';
import { useId, useState } from 'react';
import TrainerSeriesController from '@/actions/App/Http/Controllers/TrainerSeriesController';
import ChoiceSelect from '@/components/mp/choice-select';
import {
    BottomSheet,
    FloatingPanel,
    PanelHeader,
} from '@/components/trainer/session/panel-shell';
import type { PopoverAnchor } from '@/components/trainer/session/panel-shell';
import {
    ErrorText,
    PanelFooter,
    SectionLabel,
    focusRing,
} from '@/components/trainer/session/session-form-parts';
import {
    greyRowClassName,
    noteClassName,
    smallButtonClassName,
} from '@/components/trainer/ui/styles';
import { useIsMobile } from '@/hooks/use-mobile';
import { deviceToday } from '@/lib/calendar';
import { formatPrice, formatUntilDayShort } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { SeriesService, TrainerClient } from '@/types';

type Errors = Partial<Record<string, string>>;

/** Monday first, as `weekday` 1–7 of the server. */
const WEEKDAYS = [
    { letter: 'L', name: 'lunedì' },
    { letter: 'M', name: 'martedì' },
    { letter: 'M', name: 'mercoledì' },
    { letter: 'G', name: 'giovedì' },
    { letter: 'V', name: 'venerdì' },
    { letter: 'S', name: 'sabato' },
    { letter: 'D', name: 'domenica' },
];

/** Half hours from 06:00 to 22:00. */
const TIMES = Array.from({ length: 33 }, (_, index) => {
    const minutes = 6 * 60 + index * 30;

    return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${minutes % 60 === 0 ? '00' : '30'}`;
});

/**
 * The fixed weekly sessions of a client, under the quick actions: «Ogni
 * martedì alle 18:00», each with "Termina". Nothing when there are none:
 * "Rendi fissa" among the quick actions opens SeriesDialog.
 */
export default function ClientSeries({ client }: { client: TrainerClient }) {
    if (!client.registered || client.series.length === 0) {
        return null;
    }

    return (
        <ul aria-label="Sedute fisse" className="flex flex-col gap-2">
            {client.series.map((item) => (
                <SeriesRow key={item.id} item={item} />
            ))}
        </ul>
    );
}

function SeriesRow({ item }: { item: TrainerClient['series'][number] }) {
    const [confirming, setConfirming] = useState(false);
    const [processing, setProcessing] = useState(false);

    const end = (cancelFuture: boolean) =>
        router.post(
            TrainerSeriesController.end.url(item.id),
            { cancel_future: cancelFuture },
            {
                preserveScroll: true,
                onStart: () => setProcessing(true),
                onFinish: () => {
                    setProcessing(false);
                    setConfirming(false);
                },
            },
        );

    const details = [
        `${item.name} · ${item.minutes} min`,
        item.usesPackage && 'dal pacchetto',
        item.endsOn && `fino ${formatUntilDayShort(item.endsOn)}`,
        `${item.upcomingCount} già in calendario`,
    ].filter(Boolean);

    return (
        <li
            className={cn(
                greyRowClassName,
                'flex flex-col gap-3 py-3.5 pr-3 pl-4',
            )}
        >
            <div className="flex items-center gap-3">
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="text-[13px] text-muted-foreground">
                        Seduta fissa
                    </span>
                    <span className="text-[17px] font-semibold">
                        {item.label}
                    </span>
                    <span className={noteClassName}>{details.join(' · ')}</span>
                </span>
                {!confirming && (
                    <button
                        type="button"
                        onClick={() => setConfirming(true)}
                        className={cn(smallButtonClassName, 'bg-[#1c1e21]')}
                    >
                        Termina
                    </button>
                )}
            </div>
            {confirming && (
                <div
                    role="alertdialog"
                    aria-label="Terminare la seduta fissa?"
                    className="flex flex-col gap-2.5"
                >
                    <span className="text-[15px] font-semibold">
                        Terminare? E le sedute già in calendario?
                    </span>
                    <div className="flex flex-wrap gap-2">
                        <button
                            type="button"
                            disabled={processing}
                            onClick={() => end(false)}
                            className={cn(smallButtonClassName, 'bg-[#1c1e21]')}
                        >
                            Tienile
                        </button>
                        <button
                            type="button"
                            disabled={processing}
                            onClick={() => end(true)}
                            className={cn(
                                smallButtonClassName,
                                'bg-[#1c1e21] text-destructive',
                            )}
                        >
                            Annullale tutte
                        </button>
                        <button
                            type="button"
                            onClick={() => setConfirming(false)}
                            className={cn(
                                smallButtonClassName,
                                'bg-transparent text-muted-foreground',
                            )}
                        >
                            Annulla
                        </button>
                    </div>
                    <span className={noteClassName}>
                        Avvisiamo il cliente con un solo messaggio.
                    </span>
                </div>
            )}
        </li>
    );
}

/**
 * "Rendi fissa", drawn like "Nuova seduta" of the calendar: on desktop the
 * panel under the button, on phones the sheet from the bottom. The day,
 * what, the time, from and until. For who has no account yet, or with
 * nothing to repeat, only why not.
 */
export function SeriesDialog({
    client,
    services,
    open,
    onOpenChange,
    anchor,
}: {
    client: TrainerClient;
    services: SeriesService[];
    open: boolean;
    onOpenChange: (open: boolean) => void;
    /** The "Rendi fissa" button, on desktop. */
    anchor: PopoverAnchor | null;
}) {
    const isMobile = useIsMobile();
    const firstName = client.name.split(' ')[0];
    const blocked = !client.registered
        ? `Disponibile quando ${firstName} crea un account dal suo link.`
        : services.length === 0 && client.seriesPackage === null
          ? 'Prima aggiungi un servizio in «Servizi e prezzi».'
          : null;

    const body = (
        <>
            <PanelHeader
                title="Rendi fissa una seduta"
                subtitle={blocked ?? undefined}
            />
            {blocked ? (
                <PanelFooter
                    onCancel={() => onOpenChange(false)}
                    onConfirm={() => onOpenChange(false)}
                    label="Ho capito"
                />
            ) : (
                <SeriesForm
                    key={String(open)}
                    client={client}
                    services={services}
                    onClose={() => onOpenChange(false)}
                />
            )}
        </>
    );

    return isMobile ? (
        <BottomSheet
            open={open}
            onOpenChange={onOpenChange}
            label="Rendi fissa una seduta"
        >
            {body}
        </BottomSheet>
    ) : (
        <FloatingPanel
            open={open}
            onOpenChange={onOpenChange}
            anchor={anchor}
            label="Rendi fissa una seduta"
        >
            {body}
        </FloatingPanel>
    );
}

/** The grey fields of the panels of the calendar. */
const fieldClassName =
    'h-13 w-full min-w-0 rounded-2xl border-0 bg-[#1C1E21] px-3.5 text-base font-semibold text-foreground tabular-nums scheme-dark outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#42D7D9]';

function SeriesForm({
    client,
    services,
    onClose,
}: {
    client: TrainerClient;
    services: SeriesService[];
    onClose: () => void;
}) {
    const id = useId();
    // "service:12" or "package:3"
    const [what, setWhat] = useState(
        client.seriesPackage
            ? `package:${client.seriesPackage.id}`
            : `service:${services[0]?.id ?? ''}`,
    );
    const [weekday, setWeekday] = useState(1);
    const [time, setTime] = useState('18:00');
    const [startsOn, setStartsOn] = useState(deviceToday);
    const [endsOn, setEndsOn] = useState('');
    const [errors, setErrors] = useState<Errors>({});
    const [processing, setProcessing] = useState(false);

    const [kind, chosenId] = what.split(':');

    const save = () =>
        router.post(
            TrainerSeriesController.store.url(client.recordId),
            {
                service_id: kind === 'service' ? Number(chosenId) : null,
                client_package_id: kind === 'package' ? Number(chosenId) : null,
                weekday,
                start_time: time,
                starts_on: startsOn,
                ends_on: endsOn || null,
            },
            {
                preserveScroll: true,
                onStart: () => setProcessing(true),
                onFinish: () => setProcessing(false),
                onSuccess: () => {
                    setErrors({});
                    onClose();
                },
                onError: setErrors,
            },
        );

    const options = [
        ...(client.seriesPackage
            ? [
                  {
                      value: `package:${client.seriesPackage.id}`,
                      label: `${client.seriesPackage.name} · ${client.seriesPackage.remaining} rimaste`,
                  },
              ]
            : []),
        ...services.map((service) => ({
            value: `service:${service.id}`,
            label: `${service.name} · ${service.minutes} min · ${formatPrice(service.priceCents)}`,
        })),
    ];

    return (
        <>
            <div className="flex flex-col gap-2.5">
                <SectionLabel>
                    OGNI {WEEKDAYS[weekday - 1].name.toUpperCase()}
                </SectionLabel>
                <div
                    role="group"
                    aria-label="Giorno della settimana"
                    className="grid grid-cols-7 gap-1.5"
                >
                    {WEEKDAYS.map((day, index) => {
                        const on = weekday === index + 1;

                        return (
                            <button
                                key={day.name}
                                type="button"
                                aria-label={day.name}
                                aria-pressed={on}
                                onClick={() => setWeekday(index + 1)}
                                className={cn(
                                    'h-11 w-full cursor-pointer rounded-xl border-0 text-[15px] font-bold',
                                    focusRing,
                                    on
                                        ? 'bg-[#42D7D9] text-black'
                                        : 'bg-[#1C1E21] text-foreground hover:bg-[#26282C]',
                                )}
                            >
                                {day.letter}
                            </button>
                        );
                    })}
                </div>
                <ErrorText>{errors.weekday}</ErrorText>
            </div>

            <div className="flex flex-col gap-2.5">
                <label htmlFor={`${id}-what`}>
                    <SectionLabel>SERVIZIO</SectionLabel>
                </label>
                <ChoiceSelect
                    id={`${id}-what`}
                    aria-label="Servizio"
                    align="start"
                    value={what}
                    onChange={setWhat}
                    className={cn(
                        fieldClassName,
                        'justify-between pr-3 shadow-none',
                    )}
                    options={options}
                />
                <ErrorText>
                    {errors.series ??
                        errors.service_id ??
                        errors.client_package_id}
                </ErrorText>
            </div>

            <div className="grid grid-cols-[110px_minmax(0,1fr)] gap-2.5">
                <div className="flex min-w-0 flex-col gap-2.5">
                    <label htmlFor={`${id}-time`}>
                        <SectionLabel>ALLE</SectionLabel>
                    </label>
                    <ChoiceSelect
                        id={`${id}-time`}
                        aria-label="Alle"
                        align="start"
                        value={time}
                        onChange={setTime}
                        className={cn(
                            fieldClassName,
                            'justify-between pr-3 shadow-none',
                        )}
                        options={TIMES.map((option) => ({
                            value: option,
                            label: option,
                        }))}
                    />
                    <ErrorText>{errors.start_time}</ErrorText>
                </div>
                <div className="flex min-w-0 flex-col gap-2.5">
                    <label htmlFor={`${id}-from`}>
                        <SectionLabel>DAL</SectionLabel>
                    </label>
                    <input
                        id={`${id}-from`}
                        type="date"
                        min={deviceToday()}
                        value={startsOn}
                        onChange={(event) => setStartsOn(event.target.value)}
                        aria-invalid={!!errors.starts_on}
                        className={fieldClassName}
                    />
                    <ErrorText>{errors.starts_on}</ErrorText>
                </div>
            </div>

            <div className="flex flex-col gap-2.5">
                <label htmlFor={`${id}-to`}>
                    <SectionLabel>FINO AL · FACOLTATIVO</SectionLabel>
                </label>
                <input
                    id={`${id}-to`}
                    type="date"
                    min={startsOn}
                    value={endsOn}
                    onChange={(event) => setEndsOn(event.target.value)}
                    aria-invalid={!!errors.ends_on}
                    className={fieldClassName}
                />
                <ErrorText>{errors.ends_on}</ErrorText>
            </div>

            <PanelFooter
                onCancel={onClose}
                onConfirm={save}
                label="Fissa le sedute"
                processing={processing}
            />
        </>
    );
}
