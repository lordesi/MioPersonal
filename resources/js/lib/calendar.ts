import type { CalendarEvent } from '@/types';

/** Date helpers for the trainer calendar. Every day is a Rome calendar day. */

const TIME_ZONE = 'Europe/Rome';

const romeFormatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
});

/** ISO UTC → Rome day "YYYY-MM-DD" and hour as a number (07:30 → 7.5). */
export function romeParts(iso: string | Date): { date: string; hour: number } {
    const parts = Object.fromEntries(
        romeFormatter
            .formatToParts(typeof iso === 'string' ? new Date(iso) : iso)
            .map((part) => [part.type, part.value]),
    );

    return {
        date: `${parts.year}-${parts.month}-${parts.day}`,
        hour: Number(parts.hour) + Number(parts.minute) / 60,
    };
}

/** "2026-10-05" + 3 → "2026-10-08" */
export function addDays(date: string, days: number): string {
    const day = new Date(`${date}T12:00:00Z`);
    day.setUTCDate(day.getUTCDate() + days);

    return day.toISOString().slice(0, 10);
}

/**
 * Today as "YYYY-MM-DD" on the device's clock, not in Rome: the limit of a
 * date field (`min`/`max`), which the browser compares with its own day.
 */
export function deviceToday(now: Date = new Date()): string {
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');

    return `${now.getFullYear()}-${month}-${day}`;
}

/** The 7 days of the week starting on `monday`. */
export function weekDates(monday: string): string[] {
    return Array.from({ length: 7 }, (_, index) => addDays(monday, index));
}

/** Cells of a month grid starting on Monday: null for the blank cells. */
export function monthCells(year: number, month: number): (string | null)[] {
    const first = new Date(Date.UTC(year, month - 1, 1, 12));
    const daysInMonth = new Date(Date.UTC(year, month, 0, 12)).getUTCDate();
    const leading = (first.getUTCDay() + 6) % 7;
    const cells: (string | null)[] = Array.from(
        { length: leading },
        () => null,
    );

    for (let day = 1; day <= daysInMonth; day++) {
        cells.push(
            `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
        );
    }

    while (cells.length % 7 !== 0) {
        cells.push(null);
    }

    return cells;
}

/** 7.5 → "07:30" */
export function hourLabel(hour: number): string {
    const whole = Math.floor(hour);
    const minutes = Math.round((hour - whole) * 60);

    return `${String(whole).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

/** 0 → "Nessuna seduta", 1 → "1 seduta", 4 → "4 sedute" */
export function sessionsLabel(count: number): string {
    if (count === 0) {
        return 'Nessuna seduta';
    }

    return count === 1 ? '1 seduta' : `${count} sedute`;
}

/** 1 → "1 ora", 2 → "2 ore", 1.5 → "1,5 ore": the hours of sessions of a day or week. */
export function hoursAmountLabel(hours: number): string {
    const rounded = Math.round(hours * 10) / 10;

    return rounded === 1 ? '1 ora' : `${rounded.toLocaleString('it-IT')} ore`;
}

/** "Giorgio Montana" → "G. Montana", for the small cells of the month. */
export function shortName(name: string): string {
    const parts = name.trim().split(/\s+/u);

    return parts.length > 1
        ? `${parts[0].charAt(0)}. ${parts.slice(1).join(' ')}`
        : name;
}

/** A session drawn in the calendar, confirmed or waiting for an answer. */
export type CalendarItem = {
    key: string;
    /** The booking: to select it and show its details. */
    id: number;
    /** For the link to the client's page; null once the account is deleted. */
    clientId: number | null;
    /** Rome day "YYYY-MM-DD". */
    date: string;
    /** Hours as numbers, 07:30 → 7.5. */
    from: number;
    to: number;
    /** The client's name. */
    title: string;
    /** The client's profile photo; null = the initials. */
    avatar: string | null;
    /** The service, e.g. "Seduta singola". */
    detail: string;
    place: string;
    kind: 'confirmed' | 'pending';
    /** ISO UTC strings, as the server sends them. */
    start: string;
    end: string;
    /** "Sposta" / "Annulla seduta": shown for confirmed sessions not started. */
    canChange: boolean;
    /** ISO UTC string of the time proposed to the client, if any. */
    proposedStart: string | null;
    /** "Aggiungi seduta": put in by the trainer; pending = waiting for the client. */
    fromTrainer: boolean;
    /** With someone without an account. */
    offApp: boolean;
    /** "Chiama". */
    phone: string | null;
    /** "Seduta 2 di 10"; null for a single session. */
    package: { position: number; total: number } | null;
    /** "Pagamento": the total, in cents. */
    priceCents: number;
    guestNames: string[];
    inviteLink: string | null;
    trainerNote: string | null;
};

/** The kind of session, for its color in the calendar. */
export type SessionTone = 'single' | 'first' | 'package';

/** The colors of the calendar: turquoise single, orange first session, violet package. */
export const toneColors: Record<SessionTone, string> = {
    single: '#42d7d9',
    first: '#ff9230',
    package: '#6d7cff',
};

/** "Prima seduta" (Service::FIRST_SESSION_NAME), a package, or a single session. */
export function sessionTone(
    item: Pick<CalendarItem, 'package' | 'detail'>,
): SessionTone {
    if (item.package !== null) {
        return 'package';
    }

    return item.detail.startsWith('Prima seduta') ? 'first' : 'single';
}

/** The block of a session: tinted when confirmed, dashed outline while waiting. */
export function toneStyle(
    item: Pick<CalendarItem, 'package' | 'detail' | 'kind'>,
    strength = 24,
): { background: string; border: string; dot: string } {
    const color = toneColors[sessionTone(item)];

    return item.kind === 'pending'
        ? {
              background: 'transparent',
              border: `1.5px dashed ${color}`,
              dot: color,
          }
        : {
              background: `color-mix(in srgb, ${color} ${strength}%, var(--card))`,
              border: '0',
              dot: color,
          };
}

/** The bookings of the server as calendar items, in Rome time. */
export function calendarItems(events: CalendarEvent[]): CalendarItem[] {
    return events.map((event) => {
        const start = romeParts(event.start);
        const end = romeParts(event.end);

        return {
            key: `event-${event.id}`,
            id: event.id,
            clientId: event.clientId,
            date: start.date,
            from: start.hour,
            // A session ending at midnight ends at 24, not at 0.
            to: end.date === start.date ? end.hour : 24,
            title: event.clientName,
            avatar: event.clientAvatar,
            detail: event.serviceName,
            place: event.placeLabel,
            kind: event.kind,
            start: event.start,
            end: event.end,
            canChange: event.canChange,
            proposedStart: event.proposedStart,
            fromTrainer: event.fromTrainer,
            offApp: event.offApp,
            inviteLink: event.inviteLink,
            trainerNote: event.trainerNote,
            phone: event.phone,
            package: event.package,
            priceCents: event.priceCents,
            guestNames: event.guestNames,
        };
    });
}

/** "2026-10-15" → "2026-10-12", the Monday of its week. */
export function mondayOf(date: string): string {
    const weekday = (new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7;

    return addDays(date, -weekday);
}

/** { 2026, 11 } + 1 → { year: 2026, month: 12 } (month 1-12). */
export function shiftYearMonth(
    year: number,
    month: number,
    by: number,
): { year: number; month: number } {
    const index = year * 12 + (month - 1) + by;

    return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

/** "2026-10" + 2 → "2026-12" */
export function shiftMonth(month: string, offset: number): string {
    const [year, monthNumber] = month.split('-').map(Number);
    const shifted = shiftYearMonth(year, monthNumber, offset);

    return `${shifted.year}-${String(shifted.month).padStart(2, '0')}`;
}

/** "2026-10" → "ottobre 2026" */
export function monthName(month: string): string {
    return new Intl.DateTimeFormat('it-IT', {
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC',
    }).format(new Date(`${month}-15T12:00:00Z`));
}
