import {
    ArrowUpRight,
    CalendarDays,
    Check,
    House,
    Layers,
    MapPin,
    Navigation,
    Trees,
    Video,
} from 'lucide-react';
import { useState } from 'react';
import type { ComponentType, ReactNode } from 'react';
import { DumbbellIcon } from '@/components/mp/icons';
import MonthCalendar, {
    monthsBetween,
    romeToday,
} from '@/components/mp/month-calendar';
import { profileTitle } from '@/components/trainer-profile/profile-sections';
import { Spinner } from '@/components/ui/spinner';
import type { TrainerBooking } from '@/hooks/use-trainer-booking';
import {
    freeStarts,
    perPersonLabel,
    servicePriceLabel,
    totalPriceCents,
    totalPriceLabel,
} from '@/lib/booking';
import { shiftYearMonth } from '@/lib/calendar';
import {
    formatDayLong,
    formatDayShort,
    formatDuration,
    formatPrice,
    formatTimeRange,
} from '@/lib/format';
import { cn } from '@/lib/utils';
import type { AvailabilityDay, TrainerService, TrainingPlace } from '@/types';

/** "Pacchetto 10 sedute" or a bought package: the stacked icon. */
const isPackage = (service: TrainerService) =>
    service.packageId !== null || (service.sessions ?? null) !== null;

/** Under the name: "Da 1 a 2 ore", "31,50 € a seduta". */
function serviceMeta(service: TrainerService): string {
    const sessions = service.sessions ?? null;

    if (sessions !== null && service.packageId === null) {
        return `${formatPrice(Math.round(service.priceCents / sessions))} a seduta`;
    }

    return (
        service.durationLabel.charAt(0).toUpperCase() +
        service.durationLabel.slice(1)
    );
}

/** "/ seduta", "10 sedute", nothing for a bought package. */
function priceUnit(service: TrainerService): string {
    if (service.packageId !== null) {
        return '';
    }

    const sessions = service.sessions ?? null;

    return sessions !== null ? `${sessions} sedute` : '/ seduta';
}

/** The duration in the switch: "1 h", "1 h 30", "45 min". */
function shortDuration(minutes: number): string {
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;

    if (hours === 0) {
        return `${rest} min`;
    }

    return rest === 0 ? `${hours} h` : `${hours} h ${rest}`;
}

/** "Dove" in a word: the gym's name, or what the place is. */
export const placeLabel = (place: TrainingPlace) =>
    ({
        studio: 'In studio',
        gym: place.title,
        home: 'A domicilio',
        park: 'All’aperto',
        online: 'Online',
    })[place.type];

/** The card of a place: its icon, what it is and where. */
const placeCard: Record<
    TrainingPlace['type'],
    {
        icon: ComponentType<{ className?: string }>;
        title: string;
        sub: (place: TrainingPlace) => string;
    }
> = {
    studio: {
        icon: DumbbellIcon,
        title: 'In studio',
        sub: (place) => place.title,
    },
    gym: {
        icon: DumbbellIcon,
        title: 'In palestra',
        sub: (place) => place.title,
    },
    park: {
        icon: Trees,
        title: 'All’aperto',
        sub: (place) => place.detail,
    },
    home: {
        icon: House,
        title: 'A domicilio',
        sub: (place) => place.detail,
    },
    online: {
        icon: Video,
        title: 'Online',
        sub: () => 'In videochiamata',
    },
};

/**
 * A choice of the page: grey outline, filled turquoise when chosen; a pill,
 * or a rounded box for the times.
 */
function Choice({
    pressed,
    onClick,
    box = false,
    className,
    children,
}: {
    pressed: boolean;
    onClick: () => void;
    box?: boolean;
    className?: string;
    children: ReactNode;
}) {
    return (
        <button
            type="button"
            aria-pressed={pressed}
            onClick={onClick}
            className={cn(
                'flex h-11 items-center justify-center px-4 text-[15px] font-semibold whitespace-nowrap tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
                box ? 'rounded-xl' : 'rounded-full',
                pressed
                    ? 'border-[1.5px] border-brand bg-brand text-black'
                    : 'border border-field text-foreground hover:bg-foreground/6',
                className,
            )}
        >
            {children}
        </button>
    );
}

/** A section title, with its grey subtitle. */
function SectionHeading({
    id,
    title,
    description,
}: {
    id: string;
    title: string;
    description?: string;
}) {
    return (
        <div className="flex flex-col gap-1.5">
            <h2 id={id} className={profileTitle}>
                {title}
            </h2>
            {description && (
                <p className="text-[15px] leading-5.5 text-muted-foreground md:text-base">
                    {description}
                </p>
            )}
        </div>
    );
}

/**
 * "Scegli il servizio": one card each, the chosen one outlined turquoise,
 * with its description and "Cosa include".
 */
export function ServicesSection({
    services,
    booking,
}: {
    services: TrainerService[];
    booking: TrainerBooking;
}) {
    if (services.length === 0) {
        return null;
    }

    const both =
        services.some(isPackage) &&
        services.some((service) => !isPackage(service));

    return (
        <section
            id="servizi"
            aria-labelledby="services-title"
            className="flex scroll-mt-6 flex-col gap-3 md:gap-4"
        >
            <SectionHeading
                id="services-title"
                title="Scegli il servizio"
                description={both ? 'Seduta singola o pacchetto' : undefined}
            />
            <div className="grid gap-3 md:grid-cols-[repeat(auto-fit,minmax(280px,1fr))] md:gap-4">
                {services.map((service) => {
                    const selected = service.id === booking.service?.id;
                    const Icon = isPackage(service) ? Layers : DumbbellIcon;

                    return (
                        <div
                            key={service.id}
                            className={cn(
                                'flex flex-col gap-3.5 rounded-[20px] p-4 md:p-5',
                                selected
                                    ? 'shadow-[inset_0_0_0_1.5px_var(--brand)]'
                                    : 'shadow-[inset_0_0_0_1px_#26282c]',
                            )}
                        >
                            <button
                                type="button"
                                aria-pressed={selected}
                                onClick={() =>
                                    booking.changeService(service.id)
                                }
                                className="flex min-h-11 w-full items-center gap-3 rounded-xl text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            >
                                <span
                                    aria-hidden="true"
                                    className={cn(
                                        'flex size-10 shrink-0 items-center justify-center rounded-full border md:size-11 md:rounded-[14px]',
                                        selected
                                            ? 'border-brand text-brand'
                                            : 'border-field text-muted-foreground',
                                    )}
                                >
                                    <Icon className="size-5" />
                                </span>
                                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                        <span className="text-[17px] font-semibold">
                                            {service.name}
                                        </span>
                                        {service.mostBooked && (
                                            <span className="rounded-full bg-brand px-2 py-0.5 text-[11px] font-semibold text-black">
                                                Il più prenotato
                                            </span>
                                        )}
                                    </span>
                                    <span className="text-[13px] text-muted-foreground md:text-sm">
                                        {serviceMeta(service)}
                                    </span>
                                </span>
                                <span className="text-[15px] font-semibold whitespace-nowrap tabular-nums md:text-base">
                                    {servicePriceLabel(service)}
                                </span>
                                <span
                                    aria-hidden="true"
                                    className={cn(
                                        'flex size-5.5 shrink-0 items-center justify-center rounded-full border-2',
                                        selected
                                            ? 'border-brand'
                                            : 'border-field',
                                    )}
                                >
                                    {selected && (
                                        <span className="size-2.5 rounded-full bg-brand" />
                                    )}
                                </span>
                            </button>
                            {service.note && (
                                <p className="text-[15px] leading-5.5">
                                    {service.note.charAt(0).toUpperCase() +
                                        service.note.slice(1)}
                                </p>
                            )}
                            {service.included.length > 0 && (
                                <div className="flex flex-col gap-2">
                                    <span className="text-[13px] font-semibold tracking-[0.6px] text-muted-foreground uppercase">
                                        Cosa include
                                    </span>
                                    <ul className="flex flex-col gap-2">
                                        {service.included.map((line) => (
                                            <li
                                                key={line}
                                                className="flex items-start gap-2.5 text-[15px] leading-5.25"
                                            >
                                                <Check
                                                    aria-hidden="true"
                                                    className="mt-0.5 size-4 shrink-0 text-brand"
                                                    strokeWidth={2.5}
                                                />
                                                {line}
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>
        </section>
    );
}

/** Under the cards: about the chosen place (no fields to fill in). */
function PlaceInfo({
    place,
    trainerFirstName,
}: {
    place: TrainingPlace;
    trainerFirstName: string;
}) {
    const box = 'flex items-center gap-3 rounded-2xl bg-card px-4 py-3.5';
    const pin = (
        <MapPin aria-hidden="true" className="size-4.5 shrink-0 text-brand" />
    );

    if (place.type === 'online') {
        return (
            <div className={box}>
                <Video
                    aria-hidden="true"
                    className="size-5 shrink-0 text-brand"
                />
                <p className="text-[15px] leading-5.25">
                    Ricevi il link della videochiamata quando {trainerFirstName}{' '}
                    conferma la seduta.
                </p>
            </div>
        );
    }

    if (place.type === 'home' || place.type === 'park') {
        return (
            <div className={box}>
                {pin}
                <p className="text-[15px] leading-5.25">
                    {place.type === 'home'
                        ? `${trainerFirstName} viene da te${place.detail ? ` a ${place.detail}` : ''}: l’indirizzo lo concordate dopo la conferma.`
                        : `Vi allenate in un parco${place.detail ? ` a ${place.detail}` : ''}: il punto di ritrovo lo concordate dopo la conferma.`}
                </p>
            </div>
        );
    }

    const address = [place.title, place.detail].filter(Boolean).join(', ');

    return (
        <div className={cn(box, 'py-3 pr-3')}>
            {pin}
            <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-[15px] font-semibold">
                    {place.title}
                </span>
                {place.detail && (
                    <span className="truncate text-sm text-muted-foreground">
                        {place.detail}
                    </span>
                )}
            </span>
            {place.detail && (
                <a
                    href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Indicazioni per ${address} (si apre in una nuova scheda)`}
                    className="flex h-10 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold text-foreground shadow-[inset_0_0_0_1px_var(--field)] outline-none hover:bg-foreground/6 focus-visible:ring-2 focus-visible:ring-ring"
                >
                    <Navigation aria-hidden="true" className="size-3.5" />
                    Indicazioni
                </a>
            )}
        </div>
    );
}

/**
 * "Dove vi allenate": a card for each place the trainer offers (a gym or a
 * studio, outdoors, at home, online), the chosen one turquoise; under them
 * what to know about it.
 */
export function PlacesSection({
    booking,
    trainerFirstName,
}: {
    booking: TrainerBooking;
    trainerFirstName: string;
}) {
    const { places, place: chosen } = booking;

    if (places.length === 0) {
        return null;
    }

    return (
        <section
            id="dove"
            aria-labelledby="places-title"
            className="flex scroll-mt-6 flex-col gap-3.5 md:gap-5"
        >
            <SectionHeading id="places-title" title="Dove vi allenate" />
            <div
                role="radiogroup"
                aria-labelledby="places-title"
                className="grid grid-cols-2 gap-2.5 md:grid-cols-4"
            >
                {places.map((place) => {
                    const on = place.id === booking.placeId;
                    const card = placeCard[place.type];
                    const Icon = card.icon;
                    const sub = card.sub(place);

                    return (
                        <button
                            key={place.id}
                            type="button"
                            role="radio"
                            aria-checked={on}
                            onClick={() => booking.setPlaceId(place.id)}
                            className={cn(
                                'flex min-w-0 flex-col rounded-[20px] p-1.5 text-left transition-shadow duration-150 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
                                on
                                    ? 'bg-card shadow-[inset_0_0_0_1.5px_var(--brand),0_12px_32px_-12px_rgba(66,215,217,0.35)]'
                                    : 'shadow-[inset_0_0_0_1px_#26282c] hover:bg-foreground/4',
                            )}
                        >
                            <span className="relative flex px-1.5 pt-2">
                                <span
                                    aria-hidden="true"
                                    className={cn(
                                        'flex size-12 items-center justify-center rounded-[14px] transition-colors duration-150',
                                        on
                                            ? 'bg-brand text-black'
                                            : 'bg-[#1f2124] text-brand',
                                    )}
                                >
                                    <Icon className="size-5.5" />
                                </span>
                                <span
                                    aria-hidden="true"
                                    className={cn(
                                        'absolute top-2 right-1.5 flex size-6 items-center justify-center rounded-full bg-brand text-black transition-opacity duration-150',
                                        on ? 'opacity-100' : 'opacity-0',
                                    )}
                                >
                                    <Check
                                        className="size-3.5"
                                        strokeWidth={3}
                                    />
                                </span>
                            </span>
                            <span className="flex min-w-0 flex-col gap-0.5 px-1.5 pt-3.5 pb-2">
                                <span className="text-base font-semibold">
                                    {card.title}
                                </span>
                                {sub && (
                                    <span className="truncate text-[13px] text-muted-foreground">
                                        {sub}
                                    </span>
                                )}
                            </span>
                        </button>
                    );
                })}
            </div>
            {chosen && (
                <PlaceInfo place={chosen} trainerFirstName={trainerFirstName} />
            )}
        </section>
    );
}

/**
 * "Scegli giorno e ora": the duration switch, the month (the days with free
 * times bright, the full ones grey, the past ones faded, the closed ones
 * crossed out) and, once a day is chosen, its free times; then how many
 * people when it applies.
 */
export function DayTimeSection({
    booking,
    availability,
    waitlistDays,
    trainerFirstName,
}: {
    booking: TrainerBooking;
    /** The next weeks of the trainer (Rome days). */
    availability: AvailabilityDay[];
    /** The full days where the client asked "Avvisami se si libera". */
    waitlistDays: string[];
    trainerFirstName: string;
}) {
    const { minutes, date, start, service, people } = booking;
    const today = romeToday();
    const days = new Map(availability.map((day) => [day.date, day]));
    const last = availability[availability.length - 1]?.date ?? today;

    // The months from today to the last day the trainer can be booked.
    const [todayYear, todayMonth] = today.split('-').map(Number);
    const maxOffset = Math.max(0, monthsBetween(today, last));
    const [offset, setOffset] = useState(() =>
        Math.min(maxOffset, Math.max(0, monthsBetween(today, date ?? today))),
    );
    const { year, month } = shiftYearMonth(todayYear, todayMonth, offset);

    const chosenDay = date ? days.get(date) : undefined;
    const starts = chosenDay ? freeStarts(chosenDay, minutes) : [];
    // A day open but with nothing long enough: full, with "Avvisami".
    const full =
        chosenDay !== undefined && !chosenDay.closed && starts.length === 0;
    const waiting = date !== null && waitlistDays.includes(date);
    const hours = minutes / 60;

    return (
        <section
            id="giorno"
            aria-labelledby="day-title"
            className="flex scroll-mt-6 flex-col gap-5 md:gap-6"
        >
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
                <SectionHeading
                    id="day-title"
                    title="Scegli giorno e ora"
                    description="Mostriamo solo gli orari liberi"
                />
                {booking.durations.length > 1 && (
                    <div
                        role="radiogroup"
                        aria-label="Durata della seduta"
                        className="flex rounded-full bg-card p-1"
                    >
                        {booking.durations.map((option) => (
                            <button
                                key={option}
                                type="button"
                                role="radio"
                                aria-checked={option === minutes}
                                aria-label={formatDuration(option)}
                                onClick={() => booking.changeMinutes(option)}
                                className={cn(
                                    'h-9 rounded-full px-3.5 text-sm font-semibold whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-ring',
                                    option === minutes
                                        ? 'bg-foreground text-black'
                                        : 'text-muted-foreground hover:text-foreground',
                                )}
                            >
                                {shortDuration(option)}
                            </button>
                        ))}
                    </div>
                )}
            </div>

            <div className="flex flex-col gap-5 md:gap-7">
                <MonthCalendar
                    fill
                    year={year}
                    month={month}
                    today={today}
                    selected={date}
                    onSelect={booking.changeDate}
                    day={(day) => {
                        const info = days.get(day);

                        // Past days are only faded; the days the trainer
                        // does not work (or not bookable yet) crossed out.
                        if (day < today) {
                            return { disabled: true, past: true };
                        }

                        if (!info || info.closed) {
                            return {
                                disabled: true,
                                unavailable: true,
                                note: ', non disponibile',
                            };
                        }

                        return freeStarts(info, minutes).length > 0
                            ? { disabled: false, note: ', disponibile' }
                            : {
                                  disabled: false,
                                  dim: true,
                                  note: ', al completo',
                              };
                    }}
                    previous={{
                        disabled: offset === 0,
                        onClick: () => setOffset(offset - 1),
                    }}
                    next={{
                        disabled: offset >= maxOffset,
                        onClick: () => setOffset(offset + 1),
                    }}
                />

                {/* The times only once a day is chosen. */}
                {date && (
                    <div className="flex flex-col gap-2.5 md:gap-3">
                        <span className="text-[17px] font-semibold">
                            {formatDayLong(date)}
                        </span>
                        {starts.length > 0 ? (
                            <div
                                role="group"
                                aria-label="Orari disponibili"
                                className="grid grid-cols-2 gap-2 md:grid-cols-[repeat(auto-fill,minmax(150px,1fr))]"
                            >
                                {starts.map((item) => (
                                    <Choice
                                        key={item}
                                        box
                                        pressed={item === start}
                                        onClick={() =>
                                            booking.setStart(
                                                item === start ? null : item,
                                            )
                                        }
                                        className="px-1.5"
                                    >
                                        {formatTimeRange(item, hours)}
                                    </Choice>
                                ))}
                            </div>
                        ) : (
                            <div className="flex flex-col items-start gap-3">
                                <p className="w-full rounded-[14px] bg-card px-4 py-3.5 text-[15px] text-muted-foreground">
                                    {full
                                        ? 'Giornata al completo: scegli un altro giorno.'
                                        : `In questo giorno ${trainerFirstName} non è disponibile.`}
                                </p>
                                {full && (
                                    <Choice
                                        pressed={waiting}
                                        onClick={() =>
                                            booking.toggleWaitlist(
                                                date,
                                                waiting,
                                            )
                                        }
                                    >
                                        {waiting
                                            ? 'Ti avvisiamo se si libera'
                                            : 'Avvisami se si libera'}
                                    </Choice>
                                )}
                            </div>
                        )}
                    </div>
                )}

                {service && booking.peopleMax > 1 && (
                    <fieldset className="flex min-w-0 flex-col">
                        <legend className="mb-2.5 text-[17px] font-semibold">
                            Quante persone?
                        </legend>
                        <div className="flex flex-wrap gap-2">
                            {Array.from(
                                { length: booking.peopleMax },
                                (_, index) => index + 1,
                            ).map((count) => (
                                <Choice
                                    key={count}
                                    pressed={people === count}
                                    onClick={() => booking.setPeople(count)}
                                >
                                    {count === 1 ? 'Solo io' : count}
                                </Choice>
                            ))}
                        </div>
                        {people > 1 && (
                            <p className="mt-2 text-sm text-muted-foreground">
                                {perPersonLabel(
                                    totalPriceCents(service, minutes, people),
                                    people,
                                )}
                            </p>
                        )}
                    </fieldset>
                )}
            </div>
        </section>
    );
}

/** The price now: the chosen time's total, or the service's price. */
function priceNow(
    booking: TrainerBooking,
): { amount: string; unit: string } | null {
    const { service, start, minutes, people } = booking;

    if (!service) {
        return null;
    }

    return start || people > 1
        ? { amount: totalPriceLabel(service, minutes, people), unit: '' }
        : { amount: servicePriceLabel(service), unit: priceUnit(service) };
}

/** "Lun 23 nov · 07:00–08:00", or the hint. */
const whenLabel = (booking: TrainerBooking) =>
    booking.start
        ? `${formatDayShort(booking.start)} · ${formatTimeRange(booking.start, booking.minutes / 60)}`
        : 'Scegli giorno e ora';

/** "Prenota": turquoise, with the arrow in a black circle. */
function BookButton({
    booking,
    large = false,
}: {
    booking: TrainerBooking;
    large?: boolean;
}) {
    return (
        <button
            type="button"
            disabled={booking.booking}
            onClick={booking.bookSlot}
            className={cn(
                // It comes in when the time is chosen, in place of "Scegli un orario".
                'group/book flex shrink-0 press animate-[mp-swap-in_360ms_var(--ease-ios)] items-center gap-3 rounded-full bg-[linear-gradient(180deg,#6fe4e6_0%,#42d7d9_52%,#2fc4c6_100%)] pr-1.5 text-[17px] font-semibold text-black shadow-[inset_0_1px_0_0_rgba(237,238,240,0.4),0_8px_24px_0_rgba(66,215,217,0.28)] outline-none hover:shadow-[inset_0_1px_0_0_rgba(237,238,240,0.4),0_10px_30px_0_rgba(66,215,217,0.4)] hover:brightness-105 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:opacity-70',
                large ? 'h-13 justify-between pl-6' : 'h-11 pl-5',
            )}
        >
            Prenota
            <span
                className={cn(
                    'flex items-center justify-center rounded-full bg-black text-brand',
                    large ? 'size-10' : 'size-8',
                )}
            >
                {booking.booking ? (
                    <Spinner className="size-4" />
                ) : (
                    <ArrowUpRight
                        aria-hidden="true"
                        className="size-4.5 animate-[mp-arrow-in_420ms_var(--ease-ios)_120ms_both] transition-[translate] duration-200 group-hover/book:translate-x-0.5 group-hover/book:-translate-y-0.5"
                        strokeWidth={2.4}
                    />
                )}
            </span>
        </button>
    );
}

/**
 * Phones: the bar that stays at the bottom: price, the chosen time,
 * "Scegli un orario" (to the calendar) or "Prenota".
 */
export function BookingBar({ booking }: { booking: TrainerBooking }) {
    const price = priceNow(booking);

    if (!booking.service) {
        return null;
    }

    return (
        <div className="sticky bottom-[max(1rem,env(safe-area-inset-bottom))] z-30 mx-3 mb-4 flex items-center gap-3 rounded-[22px] bg-background p-2.5 shadow-[inset_0_0_0_1px_#26282c,0_16px_48px_-8px_rgba(0,0,0,0.75)] md:hidden">
            <span
                aria-hidden="true"
                className="flex size-11 shrink-0 items-center justify-center rounded-[14px] bg-card text-brand"
            >
                <CalendarDays className="size-5" />
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-px">
                {price && (
                    <span className="text-[17px] leading-5.5 font-bold whitespace-nowrap tabular-nums">
                        {price.amount}{' '}
                        <span className="text-[13px] font-normal text-muted-foreground">
                            {price.unit}
                        </span>
                    </span>
                )}
                <span
                    // A new time: the line comes in again.
                    key={whenLabel(booking)}
                    className={cn(
                        'animate-[mp-swap-in_280ms_var(--ease-out-soft)] truncate text-[13px] leading-4.5',
                        booking.start
                            ? 'text-foreground'
                            : 'text-muted-foreground',
                    )}
                >
                    {whenLabel(booking)}
                </span>
            </span>
            {booking.start ? (
                <BookButton booking={booking} />
            ) : (
                <a
                    href="#giorno"
                    className="flex h-11 shrink-0 press items-center rounded-full bg-brand px-5 text-[17px] font-semibold whitespace-nowrap text-black outline-none hover:brightness-105 focus-visible:ring-2 focus-visible:ring-ring"
                >
                    Scegli un orario
                </a>
            )}
        </div>
    );
}

/** A step of "La tua seduta": the check, filled once it is done. */
function Step({
    done,
    href,
    label,
    value,
}: {
    done: boolean;
    href: string;
    label: string;
    value: string;
}) {
    return (
        <li className="flex items-start gap-3">
            <span
                aria-hidden="true"
                className={cn(
                    'mt-2 flex size-6 shrink-0 items-center justify-center rounded-full transition-[background-color,border-color,color] duration-300',
                    done
                        ? 'bg-brand text-black'
                        : 'border-[1.5px] border-field text-transparent',
                )}
            >
                {/* The check grows in when the step is done. */}
                <Check
                    className={cn(
                        'size-3.25 transition-[scale,opacity] duration-300 ease-ios',
                        !done && 'scale-50 opacity-0',
                    )}
                    strokeWidth={3}
                />
            </span>
            <a
                href={href}
                className="flex min-w-0 flex-1 flex-col gap-0.5 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
                <span className="text-[13px] text-muted-foreground">
                    {label}
                </span>
                <span
                    key={value}
                    className="animate-[mp-swap-in_280ms_var(--ease-out-soft)] truncate text-base font-semibold"
                >
                    {value}
                </span>
            </a>
        </li>
    );
}

/**
 * Desktop, on the right ("La tua seduta"): the price, then the steps
 * (service, place, day and time) with their checks, "Prenota" or
 * "Scegli un orario".
 */
export function BookingAside({
    booking,
    online,
    notes,
    trainerFirstName,
}: {
    booking: TrainerBooking;
    online: 'also' | 'only' | null;
    /** "Risponde in genere entro 1 ora". */
    notes: (string | null)[];
    trainerFirstName: string;
}) {
    const { service, place, places } = booking;
    const price = priceNow(booking);

    if (!service) {
        return null;
    }

    const where = place
        ? placeLabel(place)
        : places.length === 0 && online
          ? 'Online'
          : 'Da scegliere';

    return (
        <aside
            aria-labelledby="summary-title"
            className="sticky top-6 hidden flex-col gap-5 rounded-3xl p-6 shadow-[inset_0_0_0_1px_#26282c] md:flex"
        >
            <div className="flex flex-col gap-1">
                <h2
                    id="summary-title"
                    className="text-[13px] font-semibold tracking-[0.6px] text-muted-foreground uppercase"
                >
                    <span className="sr-only">
                        Prenota con {trainerFirstName}:{' '}
                    </span>
                    La tua seduta
                </h2>
                {price && (
                    <span className="text-[30px] leading-9 font-bold tabular-nums">
                        {price.amount}{' '}
                        <span className="text-[15px] font-normal text-muted-foreground">
                            {price.unit}
                        </span>
                    </span>
                )}
            </div>
            <ol className="flex flex-col gap-4">
                <Step
                    done
                    href="#servizi"
                    label="Servizio"
                    value={`${service.name}${service.options.length > 1 ? ` · ${formatDuration(booking.minutes)}` : ''}`}
                />
                {(places.length > 0 || online) && (
                    <Step
                        done={place !== null || places.length === 0}
                        href={places.length > 0 ? '#dove' : '#giorno'}
                        label="Dove"
                        value={where}
                    />
                )}
                <Step
                    done={booking.start !== null}
                    href="#giorno"
                    label="Giorno e ora"
                    value={whenLabel(booking)}
                />
            </ol>
            {booking.start ? (
                <BookButton booking={booking} large />
            ) : (
                <a
                    href="#giorno"
                    className="flex h-13 press items-center justify-center rounded-full text-[17px] font-semibold text-foreground shadow-[inset_0_0_0_1px_var(--field)] outline-none hover:bg-foreground/6 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                >
                    Scegli un orario
                </a>
            )}
            {notes.some(Boolean) && (
                <ul className="flex flex-col gap-1 text-[13px] text-muted-foreground">
                    {notes.filter(Boolean).map((note) => (
                        <li key={note}>{note}</li>
                    ))}
                </ul>
            )}
        </aside>
    );
}
