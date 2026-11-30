import { formatHours } from '@/lib/format';
import type { BookingRules } from '@/types';

/** The options are the same as TrainerProfileRequest::RULE_OPTIONS on the server. */
export const bookingRuleOptions: {
    name: keyof BookingRules;
    /** The name of the field on the server, for its error. */
    field: string;
    label: string;
    /** null = "Nessun limite". */
    options: (number | null)[];
    format: (value: number) => string;
}[] = [
    {
        name: 'noticeHours',
        field: 'notice_hours',
        label: 'Preavviso minimo',
        options: [2, 6, 12, 24, 48],
        format: formatHours,
    },
    {
        name: 'bookingWindowDays',
        field: 'booking_window_days',
        label: 'Prenotabile fino a',
        options: [14, 30, 60, 90],
        format: (n) => `${n} giorni`,
    },
    {
        name: 'breakMinutes',
        field: 'break_minutes',
        label: 'Pausa tra due sedute',
        options: [0, 15, 30],
        format: (n) => (n === 0 ? 'Nessuna' : `${n} min`),
    },
    {
        name: 'maxSessionsPerDay',
        field: 'max_sessions_per_day',
        label: 'Massimo sedute al giorno',
        options: [2, 3, 4, 5, 6, 7, 8, 10, null],
        format: String,
    },
    {
        name: 'freeCancellationHours',
        field: 'free_cancellation_hours',
        label: 'Cancellazione',
        options: [12, 24, 48],
        format: (n) => `Fino a ${n} ore prima`,
    },
];
