import { router } from '@inertiajs/react';
import { Check, Eye, Pause, Search } from 'lucide-react';
import { useId, useState } from 'react';
import TrainerProfileSettingsController from '@/actions/App/Http/Controllers/TrainerProfileSettingsController';
import SettingSwitch, {
    SettingInfoRow,
} from '@/components/account/setting-switch';
import SettingsSection from '@/components/account/settings-section';
import { AreaRowGroup, areaButtonClassName } from '@/components/mp/area-bits';
import SegmentedControl from '@/components/mp/segmented-control';
import { Input } from '@/components/ui/input';
import {
    bookableBy,
    bookableByNotes,
    bookableByOptions,
    bookableBySwitches,
} from '@/lib/bookable-by';
import type { BookableBy } from '@/lib/bookable-by';
import { addDays, romeParts } from '@/lib/calendar';
import { formatUntilDayShort } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { TrainerVisibility } from '@/types';

type PauseLength = '1w' | '2w' | '1m';
type PauseChoice = PauseLength | 'custom' | 'none';

/** "2026-10-22" + 1 month → "2026-11-22", like Carbon's addMonths() on the server. */
function addMonths(date: string, months: number): string {
    const day = new Date(`${date}T12:00:00Z`);
    day.setUTCMonth(day.getUTCMonth() + months);

    return day.toISOString().slice(0, 10);
}

/** The first day bookable again for each duration, from today in Rome. */
function pauseEnds(today: string): Record<PauseLength, string> {
    return {
        '1w': addDays(today, 7),
        '2w': addDays(today, 14),
        '1m': addMonths(today, 1),
    };
}

const pauseLabels: Record<PauseLength, string> = {
    '1w': '1 settimana',
    '2w': '2 settimane',
    '1m': '1 mese',
};

function isPaused(visibility: TrainerVisibility): boolean {
    return visibility.pausedUntil !== null || visibility.paused;
}

/** The value of "Visibilità del profilo" in the list. */
export function visibilityValue(visibility: TrainerVisibility): string {
    if (isPaused(visibility)) {
        return 'In pausa';
    }

    if (!visibility.acceptsBookings) {
        return 'Non prenotabile';
    }

    if (!visibility.visibleInSearch) {
        return 'Nascosto';
    }

    return visibility.acceptsNewClients ? 'Online' : 'Solo i tuoi clienti';
}

/** The value of "Metti in pausa" in the list. */
export function pauseValue(visibility: TrainerVisibility): string {
    if (visibility.pausedUntil !== null) {
        return `Fino ${formatUntilDayShort(visibility.pausedUntil)}`;
    }

    return visibility.paused ? 'Attiva' : 'Spenta';
}

/**
 * Saves the visibility (TrainerProfileSettingsController::updateVisibility):
 * the switches and the pause go together. The switches move at once and go
 * back if the server says no.
 */
function useVisibilitySave(visibility: TrainerVisibility) {
    const [visible, setVisible] = useState(visibility.visibleInSearch);
    const [bookings, setBookings] = useState(visibility.acceptsBookings);
    const [newClients, setNewClients] = useState(visibility.acceptsNewClients);
    const [error, setError] = useState<string | undefined>();
    const [processing, setProcessing] = useState(false);

    const save = (
        changes: {
            visible?: boolean;
            bookings?: boolean;
            newClients?: boolean;
        },
        pause?: PauseChoice,
        until?: string,
        onSuccess?: () => void,
    ) => {
        const next = {
            visible: changes.visible ?? visible,
            bookings: changes.bookings ?? bookings,
            newClients: changes.newClients ?? newClients,
        };
        const previous = { visible, bookings, newClients };

        setVisible(next.visible);
        setBookings(next.bookings);
        setNewClients(next.newClients);
        router.patch(
            TrainerProfileSettingsController.updateVisibility.url(),
            {
                visible_in_search: next.visible,
                accepts_bookings: next.bookings,
                accepts_new_clients: next.newClients,
                pause: pause ?? null,
                pause_until: pause === 'custom' ? (until ?? null) : null,
            },
            {
                preserveScroll: true,
                preserveState: true,
                onStart: () => setProcessing(true),
                onFinish: () => setProcessing(false),
                onSuccess: () => {
                    setError(undefined);
                    onSuccess?.();
                },
                onError: (errors) => {
                    setVisible(previous.visible);
                    setBookings(previous.bookings);
                    setNewClients(previous.newClients);
                    setError(errors.pause_until);
                },
            },
        );
    };

    return { visible, bookings, newClients, error, processing, save };
}

/** The dot of the state: full when online, a ring in pause, grey when off. */
function StatusDot({ tone }: { tone: 'on' | 'pause' | 'off' }) {
    return (
        <span
            aria-hidden="true"
            className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-secondary"
        >
            <span
                className={cn(
                    'size-3 rounded-full',
                    tone === 'on' && 'bg-brand ring-4 ring-brand/20',
                    tone === 'pause' && 'border-2 border-brand',
                    tone === 'off' && 'bg-muted-foreground/60',
                )}
            />
        </span>
    );
}

/**
 * "Visibilità del profilo": in the search, and who can book online (everyone,
 * only the trainer's clients, nobody). Saved at once.
 */
export default function ProfileVisibilitySection(
    visibility: TrainerVisibility,
) {
    const { visible, bookings, newClients, processing, save } =
        useVisibilitySave(visibility);
    const paused = isPaused(visibility);
    const who = bookableBy({
        acceptsBookings: bookings,
        acceptsNewClients: newClients,
    });

    const status = paused
        ? {
              tone: 'pause' as const,
              title: 'In pausa',
              hint: 'Nessuno può prenotare finché non riprendi',
          }
        : !bookings
          ? {
                tone: 'off' as const,
                title: visible
                    ? 'Non prenotabile online'
                    : 'Nascosto e non prenotabile',
                hint: 'Nessuno prenota online, nemmeno i tuoi clienti',
            }
          : !visible && !newClients
            ? {
                  tone: 'off' as const,
                  title: 'Nascosto, solo i tuoi clienti',
                  hint: 'Ti prenotano solo i tuoi clienti, dal link',
              }
            : !visible
              ? {
                    tone: 'off' as const,
                    title: 'Nascosto dalla ricerca',
                    hint: 'Raggiungibile solo con il link diretto',
                }
              : !newClients
                ? {
                      tone: 'off' as const,
                      title: 'Solo i tuoi clienti',
                      hint: 'Compari nella ricerca, ma i nuovi non possono prenotare',
                  }
                : {
                      tone: 'on' as const,
                      title: 'Online e prenotabile',
                      hint: 'I clienti ti trovano e prenotano',
                  };

    return (
        <SettingsSection
            id="visibilita"
            title="Visibilità del profilo"
            icon={Eye}
        >
            <div role="status">
                <SettingInfoRow
                    leading={<StatusDot tone={status.tone} />}
                    label={status.title}
                    value={status.hint}
                />
            </div>

            <AreaRowGroup title="Ricerca">
                <SettingSwitch
                    icon={Search}
                    label="Visibile nella ricerca"
                    description="Spento: solo con il link diretto"
                    checked={visible}
                    disabled={processing}
                    onCheckedChange={(checked) => save({ visible: checked })}
                />
            </AreaRowGroup>

            <AreaRowGroup title="Chi può prenotarti online">
                <div className="flex flex-col gap-2 py-3.5">
                    <SegmentedControl<BookableBy>
                        label="Chi può prenotarti online"
                        tone="fill"
                        options={bookableByOptions}
                        value={who}
                        onValueChange={(choice) => {
                            if (processing || choice === who) {
                                return;
                            }

                            const next = bookableBySwitches(choice, {
                                acceptsBookings: bookings,
                                acceptsNewClients: newClients,
                            });
                            save({
                                bookings: next.acceptsBookings,
                                newClients: next.acceptsNewClients,
                            });
                        }}
                    />
                    <p className="text-[15px] leading-5 text-muted-foreground">
                        {bookableByNotes[who]}
                    </p>
                </div>
            </AreaRowGroup>
        </SettingsSection>
    );
}

/**
 * "Metti in pausa": holidays. The profile stays online but can't be booked
 * until the day chosen. Saved at once.
 */
export function ProfilePauseSection(visibility: TrainerVisibility) {
    const { error, processing, save } = useVisibilitySave(visibility);
    const [customOpen, setCustomOpen] = useState(false);
    const [until, setUntil] = useState('');
    const untilId = useId();

    const today = romeParts(new Date()).date;
    const ends = pauseEnds(today);
    const tomorrow = addDays(today, 1);
    // The server accepts a pause of at most one year.
    const lastDay = addMonths(today, 12);
    const untilValid = until >= tomorrow && until <= lastDay;

    const { pausedUntil, paused: pausedWithoutEnd } = visibility;
    const paused = pausedUntil !== null || pausedWithoutEnd;
    // The option of the current pause; none: a day chosen by hand.
    const activePause = (Object.keys(ends) as PauseLength[]).find(
        (pause) => ends[pause] === pausedUntil,
    );
    const customActive = pausedUntil !== null && activePause === undefined;

    const optionClassName =
        'flex min-h-14 w-full items-center gap-3.5 border-b border-separator py-2.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset disabled:opacity-60 [@media(hover:hover)]:hover:bg-white/3';

    const mark = (active: boolean) =>
        active ? (
            <Check aria-hidden="true" className="size-5 shrink-0 text-brand" />
        ) : (
            <span aria-hidden="true" className="size-5 shrink-0" />
        );

    return (
        <SettingsSection
            id="pausa"
            title="Metti in pausa"
            icon={Pause}
            description="Il profilo resta online, ma nessuno può prenotare fino al giorno scelto."
        >
            {paused && (
                <div role="status">
                    <SettingInfoRow
                        leading={<StatusDot tone="pause" />}
                        label={
                            pausedUntil
                                ? `In pausa fino ${formatUntilDayShort(pausedUntil)}`
                                : 'In pausa'
                        }
                        value="Le sedute già confermate restano"
                        action={
                            <button
                                type="button"
                                disabled={processing}
                                onClick={() => save({}, 'none')}
                                className={areaButtonClassName('primary', 'sm')}
                            >
                                Riprendi ora
                            </button>
                        }
                    />
                </div>
            )}

            <AreaRowGroup title={paused ? 'Cambia la durata' : 'Per quanto'}>
                {(Object.keys(pauseLabels) as PauseLength[]).map((pause) => {
                    const active = activePause === pause;

                    return (
                        <button
                            key={pause}
                            type="button"
                            aria-pressed={active}
                            disabled={processing}
                            onClick={() => {
                                setCustomOpen(false);
                                save({}, active ? 'none' : pause);
                            }}
                            className={optionClassName}
                        >
                            {mark(active)}
                            <span
                                className={cn(
                                    'flex-1 text-[17px] leading-5.5 font-semibold',
                                    active && 'text-brand',
                                )}
                            >
                                {pauseLabels[pause]}
                            </span>
                            <span className="text-[15px] text-muted-foreground tabular-nums">
                                fino {formatUntilDayShort(ends[pause])}
                            </span>
                        </button>
                    );
                })}
                <button
                    type="button"
                    aria-pressed={customActive}
                    aria-expanded={customOpen}
                    onClick={() => setCustomOpen(!customOpen)}
                    className={optionClassName}
                >
                    {mark(customActive)}
                    <span
                        className={cn(
                            'flex-1 text-[17px] leading-5.5 font-semibold',
                            customActive && 'text-brand',
                        )}
                    >
                        Scegli la data
                    </span>
                    {customActive && pausedUntil && (
                        <span className="text-[15px] text-muted-foreground tabular-nums">
                            fino {formatUntilDayShort(pausedUntil)}
                        </span>
                    )}
                </button>
                {customOpen && (
                    <div className="flex flex-col gap-1.5 border-b border-separator py-3.5">
                        <label
                            htmlFor={untilId}
                            className="text-[13px] leading-4.5 font-semibold text-muted-foreground"
                        >
                            Fino al
                        </label>
                        <div className="flex flex-wrap items-center gap-2.5">
                            <Input
                                id={untilId}
                                type="date"
                                min={tomorrow}
                                max={lastDay}
                                value={until}
                                onChange={(event) =>
                                    setUntil(event.target.value)
                                }
                                aria-invalid={!!error}
                                className="h-11 w-auto rounded-xl text-[17px] md:text-[15px]"
                            />
                            <button
                                type="button"
                                disabled={!untilValid || processing}
                                onClick={() =>
                                    save({}, 'custom', until, () =>
                                        setCustomOpen(false),
                                    )
                                }
                                className={areaButtonClassName('primary', 'md')}
                            >
                                Metti in pausa
                            </button>
                        </div>
                        {error && (
                            <p className="text-sm text-destructive">{error}</p>
                        )}
                    </div>
                )}
            </AreaRowGroup>
        </SettingsSection>
    );
}
