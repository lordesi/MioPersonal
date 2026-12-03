import { Head, Link } from '@inertiajs/react';
import ActivityList from '@/components/admin/activity-list';
import { useFeatures, withFeatures } from '@/lib/features';
import { formatPercent } from '@/lib/format';
import {
    bookings,
    gymVerification,
    reports,
    settings,
    verification,
} from '@/routes/admin';
import type { AdminActivityRow } from '@/types';

type OverviewProps = {
    todo: {
        verificationCount: number;
        oldestWaitDays: number;
        gymVerificationCount: number;
        oldestGymWaitDays: number;
        expiredToday: number;
        /** Profiles and reviews reported with "Segnala", not checked yet. */
        reportedCount: number;
    };
    stats: {
        users: number;
        usersThisWeek: number;
        /** Trainers who used the web app in the last 24 hours. */
        activeTrainers: number;
        /** Published gyms: the ones clients find in the search. */
        activeGyms: number;
        bookingsThisWeek: number;
        bookingsLastWeek: number;
        confirmedRate: number;
        expiredRate: number;
        declinedRate: number;
    };
    /** The latest lines of the "Registro attività". */
    activity: AdminActivityRow[];
};

/** (1, 'giorno', 'giorni') → "1 giorno"; (3, …) → "3 giorni" */
function plural(count: number, one: string, many: string): string {
    return `${count} ${count === 1 ? one : many}`;
}

export default function Overview({ todo, stats, activity }: OverviewProps) {
    // The gyms' cards only while they are switched on (lib/features.ts).
    const features = useFeatures();
    const todoCards = withFeatures(
        [
            {
                count: todo.verificationCount,
                label: 'Trainer da verificare',
                hint: `Il più vecchio aspetta da ${plural(todo.oldestWaitDays, 'giorno', 'giorni')}`,
                href: verification(),
            },
            {
                count: todo.gymVerificationCount,
                label: 'Palestre da verificare',
                hint: `La più vecchia aspetta da ${plural(todo.oldestGymWaitDays, 'giorno', 'giorni')}`,
                href: gymVerification(),
                feature: 'gyms' as const,
            },
            {
                count: todo.expiredToday,
                label: 'Prenotazioni decadute oggi',
                hint: 'Trainer che non hanno risposto in 24 h',
                href: bookings(),
            },
            {
                count: todo.reportedCount,
                label: 'Profili e recensioni segnalati',
                hint: 'Segnalati dagli utenti',
                href: reports(),
            },
        ],
        features,
    );

    const weekChange =
        (stats.bookingsThisWeek - stats.bookingsLastWeek) /
        stats.bookingsLastWeek;
    // No bookings the week before: a percentage would be "infinite".
    const weekDetail =
        stats.bookingsLastWeek === 0
            ? 'Nessuna la settimana prima'
            : `${weekChange >= 0 ? '+' : '−'}${formatPercent(Math.abs(weekChange), 0)} rispetto alla settimana prima`;

    const statCards = withFeatures(
        [
            {
                label: 'Iscritti totali',
                value: String(stats.users),
                detail: `+${stats.usersThisWeek} questa settimana`,
            },
            {
                label: 'Trainer attivi',
                value: String(stats.activeTrainers),
                detail: 'Hanno usato l’app nelle ultime 24 ore',
            },
            {
                label: 'Palestre attive',
                value: String(stats.activeGyms),
                detail: 'Visibili nella ricerca',
                feature: 'gyms' as const,
            },
            {
                label: 'Prenotazioni (7 giorni)',
                value: String(stats.bookingsThisWeek),
                detail: weekDetail,
            },
            {
                label: 'Prenotazioni confermate',
                value: formatPercent(stats.confirmedRate, 0),
                detail: `Decadute: ${formatPercent(stats.expiredRate, 0)}, rifiutate: ${formatPercent(stats.declinedRate, 0)}`,
            },
        ],
        features,
    );

    return (
        <>
            <Head title="Admin · Panoramica" />

            <section
                aria-label="Da fare"
                className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
            >
                {todoCards.map((card) => (
                    <Link
                        key={card.label}
                        href={card.href}
                        className="flex flex-col items-start gap-1.5 rounded-[14px] border bg-card p-4 hover:border-foreground"
                    >
                        <span className="text-4xl font-bold tracking-tighter tabular-nums">
                            {card.count}
                        </span>
                        <span className="text-[15px] font-semibold">
                            {card.label}
                        </span>
                        <span className="text-xs text-muted-foreground">
                            {card.hint}
                        </span>
                        <span className="mt-1 text-[13px] font-semibold underline">
                            Apri
                        </span>
                    </Link>
                ))}
            </section>

            <section
                aria-label="Numeri"
                className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5"
            >
                {statCards.map((card) => (
                    <div
                        key={card.label}
                        className="flex flex-col gap-1 rounded-[14px] bg-primary p-4 text-primary-foreground"
                    >
                        <span className="text-[13px] opacity-70">
                            {card.label}
                        </span>
                        <span className="text-[28px] leading-8.5 font-bold tracking-tighter tabular-nums">
                            {card.value}
                        </span>
                        <span className="text-xs tabular-nums opacity-70">
                            {card.detail}
                        </span>
                    </div>
                ))}
            </section>

            <section
                aria-labelledby="activity-title"
                className="flex flex-col gap-3"
            >
                <div className="flex flex-wrap items-end justify-between gap-2">
                    <h2 id="activity-title" className="text-lg font-semibold">
                        Ultime azioni del team
                    </h2>
                    <Link
                        href={settings()}
                        className="text-[13px] font-semibold underline"
                    >
                        Tutto il registro
                    </Link>
                </div>
                <ActivityList activity={activity} />
            </section>
        </>
    );
}

Overview.layout = { section: 'overview' };
