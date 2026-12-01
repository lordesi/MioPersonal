import { Pencil, Trash2, X } from 'lucide-react';
import { useId, useState } from 'react';
import type { ReactNode } from 'react';
import { AreaSwitch } from '@/components/mp/area-bits';
import type {
    PricePackage,
    Pricing,
    SessionType,
} from '@/components/onboarding/trainer/draft';
import {
    emptyPackage,
    firstSessionType,
    groupPrices,
    INCLUDED_LINE_MAX,
    INCLUDED_MAX,
    MAX_PACKAGES,
    MAX_PEOPLE,
    MAX_SESSION_TYPES,
    NOTE_MAX,
    PACKAGE_SESSIONS,
    SESSION_NAME_MAX,
    sessionNameError,
} from '@/components/onboarding/trainer/draft';
import EuroInput from '@/components/trainer/services/euro-input';
import {
    NEW_SESSION_NAME,
    PACKAGE_SESSION_OPTIONS,
    packageComparison,
    removeDuration,
    shortDuration,
    withCurrent,
} from '@/components/trainer/services/pricing';
import { formatPrice } from '@/lib/format';
import { cn } from '@/lib/utils';

/** The durations offered; one saved before (2 h 30) stays among them. */
const DURATIONS = [30, 60, 90, 120];

/** Every duration of at least one kind of session, shortest first. */
function allDurations(pricing: Pricing): number[] {
    return [
        ...new Set(
            pricing.sessions.flatMap((session) =>
                session.prices.map((price) => price.minutes),
            ),
        ),
    ].sort((a, b) => a - b);
}

/* The look of "Disponibilità": no boxes around the sections, only spacing,
   the grey fields and chips of its ranges and rules. */
const sectionTitleClassName =
    'text-[22px] leading-7 font-bold tracking-[-0.01em]';
const fieldLabelClassName = 'text-sm font-semibold';
const noteClassName = 'text-sm text-muted-foreground';
/** "+ Fascia" of "Disponibilità": turquoise text. */
const linkButtonClassName =
    'inline-flex h-10 items-center self-start rounded-xl px-1 text-[15px] font-semibold text-brand outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40';
/** "Copia" of "Disponibilità": the small grey button. */
const smallButtonClassName =
    'inline-flex h-8.5 shrink-0 items-center gap-1.5 rounded-[10px] bg-card px-3 text-sm font-semibold text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring';
const binClassName =
    'flex size-8.5 shrink-0 items-center justify-center rounded-[10px] bg-card text-muted-foreground outline-none hover:text-destructive focus-visible:ring-2 focus-visible:ring-ring';
const textFieldClassName =
    'w-full min-w-0 rounded-[14px] border border-transparent bg-card px-4 text-base text-foreground outline-none placeholder:text-muted-foreground focus-visible:border-brand aria-invalid:border-destructive';

/** A chip to choose: turquoise when on, grey when off (the ranges of "Disponibilità"). */
function chipClassName(on: boolean): string {
    return cn(
        'inline-flex h-10 items-center rounded-xl px-3.5 text-[15px] font-semibold tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring',
        on
            ? 'bg-primary text-primary-foreground'
            : 'bg-card text-muted-foreground hover:text-foreground',
    );
}

/**
 * "Servizi e prezzi", drawn like "Disponibilità": on the left "Le tue
 * sedute", one after the other with their durations and a price for each;
 * on the right (under, on phones) the extras with their switches, as "Regole
 * di prenotazione". Description and "Cosa è incluso" open only on request.
 * Online costs as in person.
 */
export default function ServicesEditor({
    pricing,
    onChange,
}: {
    pricing: Pricing;
    onChange: (pricing: Pricing) => void;
}) {
    const durations = allDurations(pricing);

    const change = (changes: Partial<Pricing>) =>
        onChange({ ...pricing, ...changes });
    const changeSession = (index: number, changes: Partial<SessionType>) =>
        change({
            sessions: pricing.sessions.map((session, i) =>
                i === index ? { ...session, ...changes } : session,
            ),
        });

    return (
        <div className="flex flex-col gap-11 lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start lg:gap-14">
            <section
                aria-labelledby="services-sessions"
                className="flex min-w-0 flex-col gap-1"
            >
                <div className="flex flex-col gap-1">
                    <h2
                        id="services-sessions"
                        className={sectionTitleClassName}
                    >
                        Le tue sedute
                    </h2>
                    <p className={noteClassName}>
                        Scegli quanto durano e scrivi il prezzo di ognuna.
                    </p>
                </div>
                <ul className="flex flex-col">
                    {pricing.sessions.map((session, index) => (
                        <SessionItem
                            key={index}
                            session={session}
                            nameError={
                                session.name.trim() === ''
                                    ? null
                                    : sessionNameError(pricing.sessions, index)
                            }
                            onChange={(changes) =>
                                changeSession(index, changes)
                            }
                            onRemove={
                                pricing.sessions.length > 1
                                    ? () =>
                                          change({
                                              sessions: pricing.sessions.filter(
                                                  (_, i) => i !== index,
                                              ),
                                          })
                                    : undefined
                            }
                        />
                    ))}
                </ul>
                {pricing.sessions.length < MAX_SESSION_TYPES && (
                    <button
                        type="button"
                        onClick={() =>
                            change({
                                sessions: [
                                    ...pricing.sessions,
                                    { ...firstSessionType, name: '' },
                                ],
                            })
                        }
                        className={linkButtonClassName}
                    >
                        + Aggiungi un tipo di seduta
                    </button>
                )}
            </section>

            <section
                aria-labelledby="services-extras"
                className="flex flex-col gap-1 lg:sticky lg:top-6"
            >
                <div className="flex flex-col gap-1">
                    <h2 id="services-extras" className={sectionTitleClassName}>
                        Extra
                    </h2>
                    <p className={noteClassName}>
                        Facoltativi: attiva solo quelli che ti servono.
                    </p>
                </div>
                <FirstSession
                    pricing={pricing}
                    durations={durations}
                    change={change}
                />
                <Friends
                    pricing={pricing}
                    change={change}
                    changeSession={changeSession}
                />
                <Packages
                    pricing={pricing}
                    durations={durations}
                    change={change}
                />
            </section>
        </div>
    );
}

/**
 * A kind of session: its name with "Rinomina" and the bin, the durations
 * as chips, a price under each chosen one, then "+ Descrizione" and
 * "+ Cosa è incluso" (open already when written).
 */
function SessionItem({
    session,
    nameError,
    onChange,
    onRemove,
}: {
    session: SessionType;
    nameError: string | null;
    onChange: (changes: Partial<SessionType>) => void;
    onRemove?: () => void;
}) {
    const id = useId();
    const name = session.name.trim() || 'questo tipo di seduta';
    const included = session.included ?? [];
    const minutes = session.prices.map((price) => price.minutes);
    // A new one starts with its name to write.
    const [renaming, setRenaming] = useState(session.name.trim() === '');
    const [showNote, setShowNote] = useState(session.note.trim() !== '');
    const [showIncluded, setShowIncluded] = useState(included.length > 0);
    const [line, setLine] = useState('');
    const editingName = renaming || nameError !== null;

    const toggleDuration = (value: number) =>
        onChange(
            minutes.includes(value)
                ? removeDuration(session, value)
                : {
                      prices: [
                          ...session.prices,
                          { minutes: value, priceCents: null },
                      ].sort((a, b) => a.minutes - b.minutes),
                  },
        );

    const addLine = () => {
        const text = line.trim();

        if (text === '' || included.length >= INCLUDED_MAX) {
            return;
        }

        onChange({ included: [...included, text] });
        setLine('');
    };

    return (
        <li className="flex flex-col gap-3.5 py-5">
            <div className="flex items-center gap-3">
                {editingName ? (
                    <input
                        id={`${id}-name`}
                        // A new kind of session: straight to its name.
                        autoFocus={session.name === ''}
                        value={session.name}
                        maxLength={SESSION_NAME_MAX}
                        placeholder="Nome, es. Seduta singola o Boxe"
                        aria-label="Nome del tipo di seduta"
                        aria-invalid={nameError !== null}
                        aria-describedby={nameError ? `${id}-error` : undefined}
                        onChange={(event) =>
                            onChange({ name: event.target.value })
                        }
                        onBlur={() =>
                            session.name.trim() !== '' && setRenaming(false)
                        }
                        onKeyDown={(event) => {
                            // Enter ends the name instead of saving the page.
                            if (event.key === 'Enter') {
                                event.preventDefault();
                                event.currentTarget.blur();
                            }
                        }}
                        className={cn(
                            textFieldClassName,
                            'h-11 flex-1 text-[17px] font-bold',
                        )}
                    />
                ) : (
                    <b className="min-w-0 flex-1 truncate text-[17px] font-bold">
                        {session.name.trim() || NEW_SESSION_NAME}
                    </b>
                )}
                {!editingName && (
                    <button
                        type="button"
                        onClick={() => setRenaming(true)}
                        aria-label={`Rinomina ${name}`}
                        className={smallButtonClassName}
                    >
                        <Pencil aria-hidden="true" className="size-4" />
                        Rinomina
                    </button>
                )}
                {onRemove && (
                    <button
                        type="button"
                        onClick={onRemove}
                        aria-label={`Elimina ${name}`}
                        className={binClassName}
                    >
                        <Trash2 aria-hidden="true" className="size-4" />
                    </button>
                )}
            </div>
            {nameError && (
                <p
                    id={`${id}-error`}
                    className="-mt-1.5 text-[13px] leading-4.5 text-destructive"
                >
                    {nameError}
                </p>
            )}

            <div
                role="group"
                aria-label={`Durate di ${name}`}
                className="flex flex-wrap gap-2"
            >
                {[...new Set([...DURATIONS, ...minutes])]
                    .sort((a, b) => a - b)
                    .map((value) => (
                        <button
                            key={value}
                            type="button"
                            aria-pressed={minutes.includes(value)}
                            onClick={() => toggleDuration(value)}
                            className={chipClassName(minutes.includes(value))}
                        >
                            {shortDuration(value)}
                        </button>
                    ))}
            </div>

            {session.prices.length === 0 ? (
                <p className="text-sm text-[#ff9230]">
                    Scegli almeno una durata.
                </p>
            ) : (
                <div className="grid grid-cols-2 gap-x-2.5 gap-y-3.5 sm:grid-cols-3">
                    {session.prices.map((price, index) => (
                        <PriceField
                            key={price.minutes}
                            label={`Prezzo ${shortDuration(price.minutes)}`}
                            ariaLabel={`Prezzo di ${name}, ${shortDuration(price.minutes)}`}
                            value={price.priceCents}
                            onChange={(priceCents) =>
                                onChange({
                                    prices: session.prices.map((item, i) =>
                                        i === index
                                            ? { ...item, priceCents }
                                            : item,
                                    ),
                                })
                            }
                        />
                    ))}
                </div>
            )}

            {showNote && (
                <div className="flex flex-col gap-2">
                    <div className="flex items-baseline justify-between">
                        <label
                            htmlFor={`${id}-note`}
                            className={fieldLabelClassName}
                        >
                            Descrizione
                        </label>
                        <span className="text-[13px] text-muted-foreground tabular-nums">
                            {session.note.length}/{NOTE_MAX}
                        </span>
                    </div>
                    <textarea
                        id={`${id}-note`}
                        rows={3}
                        maxLength={NOTE_MAX}
                        value={session.note}
                        autoFocus={session.note === ''}
                        placeholder="Es. Allenamento funzionale, adatto anche a chi inizia. Porta scarpe comode e un asciugamano."
                        onChange={(event) =>
                            onChange({ note: event.target.value })
                        }
                        className={cn(
                            textFieldClassName,
                            'min-h-24 resize-y py-3 leading-5.5',
                        )}
                    />
                </div>
            )}

            {showIncluded && (
                <div className="flex flex-col gap-2">
                    <span id={`${id}-included`} className={fieldLabelClassName}>
                        Cosa è incluso
                    </span>
                    {included.length > 0 && (
                        <ul
                            aria-labelledby={`${id}-included`}
                            className="flex flex-wrap gap-2"
                        >
                            {included.map((item, index) => (
                                <li
                                    key={`${item}-${index}`}
                                    className="inline-flex h-10 max-w-full items-center rounded-xl bg-card pl-3.5 text-[15px] font-semibold"
                                >
                                    <span className="truncate">{item}</span>
                                    <button
                                        type="button"
                                        aria-label={`Togli «${item}»`}
                                        onClick={() =>
                                            onChange({
                                                included: included.filter(
                                                    (_, i) => i !== index,
                                                ),
                                            })
                                        }
                                        className="mr-1 ml-0.5 flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                                    >
                                        <X
                                            aria-hidden="true"
                                            className="size-4"
                                        />
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}
                    {included.length < INCLUDED_MAX && (
                        <div className="flex items-center gap-2">
                            <input
                                value={line}
                                maxLength={INCLUDED_LINE_MAX}
                                autoFocus={included.length === 0}
                                aria-label={`Cosa è incluso in ${name}`}
                                placeholder="Es. Scheda di allenamento"
                                onChange={(event) =>
                                    setLine(event.target.value)
                                }
                                onKeyDown={(event) => {
                                    // Enter adds the line instead of saving the page.
                                    if (event.key === 'Enter') {
                                        event.preventDefault();
                                        addLine();
                                    }
                                }}
                                className={cn(textFieldClassName, 'h-12.5')}
                            />
                            <button
                                type="button"
                                onClick={addLine}
                                disabled={line.trim() === ''}
                                className="h-12.5 shrink-0 rounded-[14px] bg-primary px-4.5 text-[15px] font-semibold text-primary-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40"
                            >
                                Aggiungi
                            </button>
                        </div>
                    )}
                </div>
            )}

            {(!showNote || !showIncluded) && (
                <div className="-my-1 flex flex-wrap gap-x-4">
                    {!showNote && (
                        <button
                            type="button"
                            onClick={() => setShowNote(true)}
                            className={linkButtonClassName}
                        >
                            + Descrizione
                        </button>
                    )}
                    {!showIncluded && (
                        <button
                            type="button"
                            onClick={() => setShowIncluded(true)}
                            className={linkButtonClassName}
                        >
                            + Cosa è incluso
                        </button>
                    )}
                </div>
            )}
        </li>
    );
}

/** A price with its label above: the fields of "Regole di prenotazione". */
function PriceField({
    label,
    ariaLabel,
    hint,
    value,
    onChange,
}: {
    label: string;
    ariaLabel?: string;
    hint?: string;
    value: number | null;
    onChange: (cents: number | null) => void;
}) {
    const id = useId();

    return (
        <div className="flex min-w-0 flex-col gap-2">
            <label htmlFor={id} className={fieldLabelClassName}>
                {label}
            </label>
            <EuroInput
                id={id}
                aria-label={ariaLabel}
                aria-describedby={hint ? `${id}-hint` : undefined}
                value={value}
                onChange={onChange}
                className="h-12.5 rounded-[14px] border-transparent focus-within:border-brand focus-within:ring-0 [&_input]:text-base"
            />
            {hint && (
                <span
                    id={`${id}-hint`}
                    className="text-[13px] leading-4.5 text-muted-foreground"
                >
                    {hint}
                </span>
            )}
        </div>
    );
}

/** A row of the extras, as "Conferma automatica": title, grey line, switch. */
function ExtraRow({
    title,
    note,
    action,
    children,
}: {
    title: string;
    note: string;
    action?: (labelledBy: string, describedBy: string) => ReactNode;
    children?: ReactNode;
}) {
    const id = useId();

    return (
        <div className="flex flex-col gap-3.5 py-4">
            <div className="flex items-center gap-3.5">
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <b id={`${id}-title`} className="text-[17px] leading-5.5">
                        {title}
                    </b>
                    <span id={`${id}-note`} className={noteClassName}>
                        {note}
                    </span>
                </span>
                {action?.(`${id}-title`, `${id}-note`)}
            </div>
            {children}
        </div>
    );
}

/**
 * "Prima seduta scontata": on, its price (0 = free). The duration is not
 * asked: the saved one, or the shortest of the sessions.
 */
function FirstSession({
    pricing,
    durations,
    change,
}: {
    pricing: Pricing;
    durations: number[];
    change: (changes: Partial<Pricing>) => void;
}) {
    const first = pricing.firstSession;

    return (
        <ExtraRow
            title="Prima seduta scontata"
            note="Un prezzo più basso per chi prenota con te la prima volta."
            action={(labelledBy, describedBy) => (
                <AreaSwitch
                    checked={first.enabled}
                    onToggle={() =>
                        change({
                            firstSession: {
                                ...first,
                                enabled: !first.enabled,
                                minutes:
                                    durations.length === 0 ||
                                    durations.includes(first.minutes)
                                        ? first.minutes
                                        : durations[0],
                            },
                        })
                    }
                    labelledBy={labelledBy}
                    describedBy={describedBy}
                />
            )}
        >
            {first.enabled && (
                <div className="grid grid-cols-2 gap-x-2.5">
                    <PriceField
                        label="Prezzo"
                        ariaLabel="Prezzo della prima seduta"
                        hint="0 € = gratis"
                        value={first.priceCents}
                        onChange={(priceCents) =>
                            change({ firstSession: { ...first, priceCents } })
                        }
                    />
                </div>
            )}
        </ExtraRow>
    );
}

/**
 * "Porta un amico": on, up to 2 people for every kind of session; then for
 * each kind how many at most and the total price for each number of people.
 */
function Friends({
    pricing,
    change,
    changeSession,
}: {
    pricing: Pricing;
    change: (changes: Partial<Pricing>) => void;
    changeSession: (index: number, changes: Partial<SessionType>) => void;
}) {
    const on = pricing.sessions.some((session) => session.maxPeople > 1);

    return (
        <ExtraRow
            title="Porta un amico"
            note="Chi prenota può portare altre persone nella stessa seduta."
            action={(labelledBy, describedBy) => (
                <AreaSwitch
                    checked={on}
                    // On: up to 2 people for every kind; off: only the booker.
                    onToggle={() =>
                        change({
                            sessions: pricing.sessions.map((session) => ({
                                ...session,
                                maxPeople: on ? 1 : 2,
                                group: [],
                            })),
                        })
                    }
                    labelledBy={labelledBy}
                    describedBy={describedBy}
                />
            )}
        >
            {on &&
                pricing.sessions.map((session, index) => {
                    const name =
                        session.name.trim() || `Tipo di seduta ${index + 1}`;
                    const group = groupPrices(session);

                    return (
                        <div key={index} className="flex flex-col gap-2.5">
                            <span className={fieldLabelClassName}>
                                {name}: persone al massimo
                            </span>
                            <div
                                role="group"
                                aria-label={`Persone al massimo, ${name}`}
                                className="flex flex-wrap gap-2"
                            >
                                {Array.from(
                                    { length: MAX_PEOPLE },
                                    (_, i) => i + 1,
                                ).map((people) => (
                                    <button
                                        key={people}
                                        type="button"
                                        aria-pressed={
                                            session.maxPeople === people
                                        }
                                        onClick={() =>
                                            changeSession(index, {
                                                maxPeople: people,
                                            })
                                        }
                                        className={chipClassName(
                                            session.maxPeople === people,
                                        )}
                                    >
                                        {people === 1
                                            ? 'Solo chi prenota'
                                            : people}
                                    </button>
                                ))}
                            </div>
                            {group.length > 0 && (
                                <div className="grid grid-cols-2 gap-x-2.5 gap-y-3.5">
                                    {group.map((item) => (
                                        <PriceField
                                            key={`${item.people}-${item.minutes}`}
                                            label={`${item.people} persone · ${shortDuration(item.minutes)}`}
                                            ariaLabel={`${name}: prezzo totale per ${item.people} persone, ${shortDuration(item.minutes)}`}
                                            value={item.priceCents}
                                            onChange={(priceCents) =>
                                                changeSession(index, {
                                                    group: [
                                                        ...group.filter(
                                                            (other) =>
                                                                other.people !==
                                                                    item.people ||
                                                                other.minutes !==
                                                                    item.minutes,
                                                        ),
                                                        { ...item, priceCents },
                                                    ],
                                                })
                                            }
                                        />
                                    ))}
                                </div>
                            )}
                        </div>
                    );
                })}
            {on && (
                <p className="text-[13px] leading-4.5 text-muted-foreground">
                    Il prezzo è per tutta la seduta, non a persona.
                </p>
            )}
        </ExtraRow>
    );
}

/** "Pacchetti": each with its sessions, duration and total price, then "+ Pacchetto". */
function Packages({
    pricing,
    durations,
    change,
}: {
    pricing: Pricing;
    durations: number[];
    change: (changes: Partial<Pricing>) => void;
}) {
    const changePackage = (index: number, changes: Partial<PricePackage>) =>
        change({
            packages: pricing.packages.map((item, i) =>
                i === index ? { ...item, ...changes } : item,
            ),
        });

    return (
        <ExtraRow
            title="Pacchetti"
            note="Più sedute insieme a un prezzo scontato."
        >
            {pricing.packages.map((item, index) => (
                <PackageItem
                    key={index}
                    item={item}
                    index={index}
                    durations={durations}
                    sessions={pricing.sessions}
                    onChange={(changes) => changePackage(index, changes)}
                    onRemove={() =>
                        change({
                            packages: pricing.packages.filter(
                                (_, i) => i !== index,
                            ),
                        })
                    }
                />
            ))}
            {pricing.packages.length < MAX_PACKAGES && (
                <button
                    type="button"
                    onClick={() =>
                        change({
                            packages: [
                                ...pricing.packages,
                                {
                                    ...emptyPackage,
                                    minutes: durations.includes(
                                        emptyPackage.minutes,
                                    )
                                        ? emptyPackage.minutes
                                        : (durations[0] ??
                                          emptyPackage.minutes),
                                },
                            ],
                        })
                    }
                    className={cn(linkButtonClassName, '-my-1')}
                >
                    + Pacchetto
                </button>
            )}
        </ExtraRow>
    );
}

/** A package: "10 sedute da 1 h", the bin, the chips, the total and the saving. */
function PackageItem({
    item,
    index,
    durations,
    sessions,
    onChange,
    onRemove,
}: {
    item: PricePackage;
    index: number;
    durations: number[];
    sessions: SessionType[];
    onChange: (changes: Partial<PricePackage>) => void;
    onRemove: () => void;
}) {
    const { separateCents, savingCents, percent } = packageComparison(
        item,
        sessions,
    );

    return (
        <div className="flex flex-col gap-3 pb-2">
            <div className="flex items-center gap-3">
                <span className="min-w-0 flex-1 text-[15px] font-semibold">
                    {item.sessions} sedute da {shortDuration(item.minutes)}
                    {item.priceCents ? (
                        <span className="font-normal text-muted-foreground">
                            {` · ${formatPrice(Math.round(item.priceCents / item.sessions))} a seduta`}
                        </span>
                    ) : null}
                </span>
                <button
                    type="button"
                    onClick={onRemove}
                    aria-label={`Elimina il pacchetto ${index + 1}`}
                    className={binClassName}
                >
                    <Trash2 aria-hidden="true" className="size-4" />
                </button>
            </div>
            <div
                role="group"
                aria-label={`Sedute del pacchetto ${index + 1}`}
                className="flex flex-wrap gap-2"
            >
                {withCurrent(PACKAGE_SESSION_OPTIONS, item.sessions)
                    .filter(
                        (count) =>
                            count >= PACKAGE_SESSIONS.min &&
                            count <= PACKAGE_SESSIONS.max,
                    )
                    .map((count) => (
                        <button
                            key={count}
                            type="button"
                            aria-pressed={item.sessions === count}
                            onClick={() => onChange({ sessions: count })}
                            className={chipClassName(item.sessions === count)}
                        >
                            {count} sedute
                        </button>
                    ))}
            </div>
            <div
                role="group"
                aria-label={`Durata delle sedute del pacchetto ${index + 1}`}
                className="flex flex-wrap gap-2"
            >
                {withCurrent(
                    durations.length > 0 ? durations : [60],
                    item.minutes,
                ).map((minutes) => (
                    <button
                        key={minutes}
                        type="button"
                        aria-pressed={item.minutes === minutes}
                        onClick={() => onChange({ minutes })}
                        className={chipClassName(item.minutes === minutes)}
                    >
                        {shortDuration(minutes)}
                    </button>
                ))}
            </div>
            <div className="grid grid-cols-2 gap-x-2.5">
                <PriceField
                    label="Prezzo totale"
                    ariaLabel={`Prezzo totale del pacchetto ${index + 1}`}
                    value={item.priceCents}
                    onChange={(priceCents) => onChange({ priceCents })}
                />
            </div>
            <p className="text-[13px] leading-4.5 text-muted-foreground">
                {separateCents !== null
                    ? `Separate costerebbero ${formatPrice(separateCents)}`
                    : `Scrivi il prezzo da ${shortDuration(item.minutes)} di una seduta per vedere il risparmio`}
                {savingCents > 0 && (
                    <span className="font-semibold text-brand">
                        {` · risparmio ${formatPrice(savingCents)} (${percent}%)`}
                    </span>
                )}
            </p>
        </div>
    );
}
