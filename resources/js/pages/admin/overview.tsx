import { Head, Link } from '@inertiajs/react';
import { ArrowRight } from 'lucide-react';
import { useState } from 'react';
import ActivityList from '@/components/admin/activity-list';
import {
    MetricTile,
    periodDescription,
    periodQuery,
    seriesPoints,
} from '@/components/admin/metric-tiles';
import { Section, Segmented, StatRow } from '@/components/admin/page-parts';
import PeriodFilter from '@/components/admin/period-filter';
import {
    BarChart,
    LineChart,
    formatNumber,
} from '@/components/admin/stats-charts';
import { cn } from '@/lib/utils';
import { useAdminCan } from '@/lib/admin-permissions';
import { useFeatures, withFeatures } from '@/lib/features';
import { formatPercent, formatPrice } from '@/lib/format';
import {
    analytics,
    audit,
    bookings,
    gymVerification,
    overview,
    reports,
    verification,
} from '@/routes/admin';
import type {
    AdminActivityRow,
    AdminKpi,
    AdminPeriod,
    AdminPermission,
    AdminSeriesPoint,
} from '@/types';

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
    /** The numbers of the chosen period (App\Support\Admin\OverviewMetrics). */
    metrics: {
        period: AdminPeriod;
        kpis: AdminKpi[];
        charts: Record<
            | 'signups'
            | 'bookings'
            | 'completed'
            | 'gmv'
            | 'newTrainers'
            | 'trainers',
            AdminSeriesPoint[]
        >;
    };
    /** The latest lines of the "Registro attività" (empty without the permission). */
    activity: AdminActivityRow[];
};

/** (1, 'giorno', 'giorni') → "1 giorno"; (3, …) → "3 giorni" */
function plural(count: number, one: string, many: string): string {
    return `${count} ${count === 1 ? one : many}`;
}

export default function Overview({
    todo,
    stats,
    metrics,
    activity,
}: OverviewProps) {
    // The gyms' cards only while they are switched on (lib/features.ts).
    const features = useFeatures();
    const can = useAdminCan();
    const { period, charts } = metrics;
    const todoCards = withFeatures(
        [
            {
                count: todo.verificationCount,
                label: 'Trainer da verificare',
                hint: `Il più vecchio aspetta da ${plural(todo.oldestWaitDays, 'giorno', 'giorni')}`,
                href: verification(),
                permission: 'profiles.verify' as AdminPermission,
            },
            {
                count: todo.gymVerificationCount,
                label: 'Palestre da verificare',
                hint: `La più vecchia aspetta da ${plural(todo.oldestGymWaitDays, 'giorno', 'giorni')}`,
                href: gymVerification(),
                feature: 'gyms' as const,
                permission: 'profiles.verify' as AdminPermission,
            },
            {
                count: todo.expiredToday,
                label: 'Prenotazioni decadute oggi',
                hint: 'Trainer che non hanno risposto in 24 h',
                href: bookings(),
                permission: 'users.view' as AdminPermission,
            },
            {
                count: todo.reportedCount,
                label: 'Profili e recensioni segnalati',
                hint: 'Segnalati dagli utenti',
                href: reports(),
                permission: 'content.moderate' as AdminPermission,
            },
        ],
        features,
    ).filter((card) => can(card.permission));

    const weekChange =
        (stats.bookingsThisWeek - stats.bookingsLastWeek) /
        stats.bookingsLastWeek;
    // No bookings the week before: a percentage would be "infinite".
    const weekDetail =
        stats.bookingsLastWeek === 0
            ? 'Nessuna la settimana prima'
            : `${weekChange >= 0 ? '+' : '−'}${formatPercent(Math.abs(weekChange), 0)} sulla settimana prima`;

    // "Adesso": live, whatever the period.
    const live = withFeatures(
        [
            {
                label: 'Trainer attivi ora',
                value: formatNumber(stats.activeTrainers),
                hint: 'Hanno usato l’app nelle ultime 24 ore',
            },
            {
                label: 'Palestre visibili',
                value: formatNumber(stats.activeGyms),
                hint: 'Nella ricerca, oggi',
                feature: 'gyms' as const,
            },
            {
                label: 'Prenotazioni, ultimi 7 giorni',
                value: formatNumber(stats.bookingsThisWeek),
                hint: weekDetail,
            },
            {
                label: 'Richieste confermate',
                value: formatPercent(stats.confirmedRate, 0),
                hint: `Ultimi 30 giorni · decadute ${formatPercent(stats.expiredRate, 0)}, rifiutate ${formatPercent(stats.declinedRate, 0)}`,
            },
        ],
        features,
    );

    const kpi = (key: string) => metrics.kpis.find((item) => item.key === key);
    // "Utenti registrati" bucket by bucket: who was there before, plus the sign-ups.
    const usersBefore =
        (kpi('users')?.value ?? 0) -
        charts.signups.reduce((sum, point) => sum + point.value, 0);
    let running = usersBefore;
    const registered = charts.signups.map((point) => ({
        bucket: point.bucket,
        value: (running += point.value),
    }));

    const chartOptions: {
        value: ChartKey;
        label: string;
        points: AdminSeriesPoint[];
        kind: 'bar' | 'line';
        unit: string;
        money?: boolean;
    }[] = [
        {
            value: 'newUsers',
            label: 'Nuovi utenti',
            points: charts.signups,
            kind: 'bar',
            unit: 'Iscritti',
        },
        {
            value: 'users',
            label: 'Utenti registrati',
            points: registered,
            kind: 'line',
            unit: 'Utenti',
        },
        {
            value: 'bookings',
            label: 'Prenotazioni',
            points: charts.bookings,
            kind: 'bar',
            unit: 'Prenotazioni',
        },
        {
            value: 'completed',
            label: 'Completate',
            points: charts.completed,
            kind: 'bar',
            unit: 'Sedute',
        },
        {
            value: 'gmv',
            label: 'GMV',
            points: charts.gmv,
            kind: 'bar',
            unit: 'Euro',
            money: true,
        },
        {
            value: 'trainers',
            label: 'Profili trainer',
            points: charts.trainers,
            kind: 'line',
            unit: 'Trainer',
        },
    ];
    const [chart, setChart] = useState<ChartKey>('newUsers');
    const shown =
        chartOptions.find((option) => option.value === chart) ??
        chartOptions[0];
    const chartable = (key: string): key is ChartKey =>
        chartOptions.some((option) => option.value === key);

    // The tiles in the order a founder reads them: people, bookings, money.
    const order = [
        'newUsers',
        'users',
        'activeTrainers',
        'bookings',
        'completed',
        'cancellationRate',
        'gmv',
        'revenue',
    ];
    const tiles = order.flatMap((key) => {
        const found = kpi(key);

        return found ? [found] : [];
    });

    return (
        <>
            <Head title="Admin · Panoramica" />

            {todoCards.length > 0 && (
                <Section
                    title="Da fare"
                    description="Quello che aspetta il team, adesso."
                >
                    <div
                        className={cn(
                            'grid overflow-hidden rounded-xl border bg-card sm:grid-cols-2',
                            // As many columns as cards: no empty cell.
                            todoCards.length === 3
                                ? 'xl:grid-cols-3'
                                : todoCards.length === 4 && 'xl:grid-cols-4',
                        )}
                    >
                        {todoCards.map((card) => (
                            <Link
                                key={card.label}
                                href={card.href}
                                className="group flex flex-col gap-1 border-b p-4 last:border-b-0 hover:bg-secondary/50 xl:border-r xl:border-b-0 xl:last:border-r-0 sm:[&:nth-child(odd)]:border-r"
                            >
                                <span className="flex items-center justify-between gap-2">
                                    <span className="text-[13px] font-medium text-muted-foreground">
                                        {card.label}
                                    </span>
                                    <ArrowRight
                                        aria-hidden="true"
                                        className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground"
                                    />
                                </span>
                                <span
                                    className={cn(
                                        'text-[26px] leading-8 font-semibold tracking-tight tabular-nums',
                                        card.count === 0 &&
                                            'text-muted-foreground',
                                    )}
                                >
                                    {card.count}
                                </span>
                                <span className="text-xs text-muted-foreground">
                                    {card.count === 0
                                        ? 'Niente in attesa'
                                        : card.hint}
                                </span>
                            </Link>
                        ))}
                    </div>
                </Section>
            )}

            <Section
                title="Andamento"
                description={
                    <>
                        {periodDescription(period)}. Clicca un numero per
                        vederne il grafico.
                    </>
                }
                action={<PeriodFilter period={period} url={overview.url()} />}
            >
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    {tiles.map((item) => (
                        <MetricTile
                            key={item.key}
                            kpi={item}
                            selected={item.key === chart}
                            onSelect={
                                chartable(item.key)
                                    ? () => setChart(item.key as ChartKey)
                                    : undefined
                            }
                        />
                    ))}
                </div>

                <div className="flex flex-col gap-4 rounded-xl border bg-card p-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <h3 className="text-sm font-semibold tracking-tight">
                            {shown.label}
                            <span className="font-normal text-muted-foreground">
                                {' '}
                                ·{' '}
                                {period.bucket === 'week'
                                    ? 'per settimana'
                                    : 'per giorno'}
                            </span>
                        </h3>
                        <Segmented
                            label="Grafico"
                            options={chartOptions.map(({ value, label }) => ({
                                value,
                                label,
                            }))}
                            value={chart}
                            onChange={setChart}
                        />
                    </div>
                    {shown.kind === 'line' ? (
                        <LineChart
                            points={seriesPoints(shown.points, period)}
                            unit={shown.unit}
                            format={shown.money ? formatPrice : undefined}
                        />
                    ) : (
                        <BarChart
                            points={seriesPoints(shown.points, period)}
                            unit={shown.unit}
                            format={shown.money ? formatPrice : undefined}
                        />
                    )}
                </div>

                {can('analytics.view') && (
                    <Link
                        href={analytics.url({ query: periodQuery(period) })}
                        className="inline-flex items-center gap-1.5 self-start text-[13px] font-semibold underline-offset-4 hover:underline"
                    >
                        Conversioni, funnel, retention e città in Analisi
                        <ArrowRight aria-hidden="true" className="size-3.5" />
                    </Link>
                )}
            </Section>

            <Section
                title="Adesso"
                description="In tempo reale, non dipende dal periodo scelto."
            >
                <StatRow items={live} />
            </Section>

            {can('audit.view') && (
                <Section
                    title="Ultime azioni del team"
                    action={
                        <Link
                            href={audit()}
                            className="font-semibold underline-offset-4 hover:underline"
                        >
                            Tutto il registro
                        </Link>
                    }
                >
                    <ActivityList activity={activity} />
                </Section>
            )}
        </>
    );
}

type ChartKey =
    | 'newUsers'
    | 'users'
    | 'bookings'
    | 'completed'
    | 'gmv'
    | 'trainers';

Overview.layout = { section: 'overview' };
