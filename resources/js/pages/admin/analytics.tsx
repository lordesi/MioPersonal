import { Head, Link } from '@inertiajs/react';
import AdminPanel from '@/components/admin/admin-panel';
import {
    periodDescription,
    seriesPoints,
} from '@/components/admin/metric-tiles';
import {
    PageToolbar,
    Section,
    SectionNav,
    StatRow,
    table,
} from '@/components/admin/page-parts';
import PeriodFilter from '@/components/admin/period-filter';
import {
    BarChart,
    BarList,
    Funnel,
    formatDay,
    formatNumber,
} from '@/components/admin/stats-charts';
import { formatPercent, formatPrice, formatRating } from '@/lib/format';
import { analytics as analyticsPage, stats } from '@/routes/admin';
import type { AdminPeriod, AdminSeriesPoint } from '@/types';

type Rate = { base: number; back: number; rate: number | null };
type Row = { source: string; count: number };

type AnalyticsProps = {
    analytics: {
        period: AdminPeriod;
        events: {
            event: string;
            label: string;
            count: number;
            previous: number;
        }[];
        acquisition: {
            byRole: Row[];
            bySource: Row[];
            byCampaign: Row[];
            series: AdminSeriesPoint[];
        };
        conversion: {
            profileViews: number;
            uniqueVisitors: number;
            requesters: number;
            rate: number | null;
            /** The first day the people on the profiles were counted. */
            trackedSince: string | null;
            /** Counted only from after the start of the period. */
            partial: boolean;
        };
        funnel: { key: string; label: string; count: number }[];
        repeat: { clients: number; repeat: number; rate: number | null };
        retention: { clients: Rate; trainers: Rate; rebooking: Rate };
        trainers: {
            id: number;
            name: string;
            city: string | null;
            visitors: number;
            requests: number;
            confirmed: number;
            acceptanceRate: number | null;
            conversion: number | null;
            sessions: number;
            gmvCents: number;
            rating: number | null;
            ratingCount: number;
            responseMinutes: number | null;
        }[];
        geography: {
            city: string;
            searches: number;
            emptySearches: number;
            requests: number;
            sessions: number;
            trainers: number;
        }[];
    };
};

/** "3 su 10" under a rate: what it is made of. */
function of(part: number, whole: number): string {
    return `${formatNumber(part)} su ${formatNumber(whole)}`;
}

/** "45 min", "3 h". */
function formatMinutes(minutes: number | null): string {
    if (minutes === null) {
        return '—';
    }

    return minutes < 60 ? `${minutes} min` : `${Math.round(minutes / 60)} h`;
}

/**
 * The people on the profiles are counted only from a day: before it, a rate
 * made with them says more than it knows.
 */
function TrackingNote({ since }: { since: string | null }) {
    return (
        <span className="block text-xs text-muted-foreground">
            {since === null
                ? 'Le persone sui profili non sono ancora conteggiate: il rapporto non è affidabile.'
                : `Persone sui profili conteggiate solo dal ${formatDay(since)}: nel periodo il rapporto è incompleto.`}
        </span>
    );
}

/** "▲ +12%" between the period and the one before; "—" without a base. */
function change(count: number, previous: number): string {
    if (previous === 0) {
        return count === 0 ? '=' : '▲ da 0';
    }

    const ratio = (count - previous) / previous;

    return `${ratio > 0 ? '▲ +' : ratio < 0 ? '▼ ' : '= '}${formatPercent(ratio)}`;
}

const sections = [
    { id: 'acquisizione', label: 'Acquisizione' },
    { id: 'domanda', label: 'Domanda' },
    { id: 'funnel', label: 'Funnel' },
    { id: 'fidelizzazione', label: 'Fidelizzazione' },
    { id: 'trainer', label: 'Trainer' },
    { id: 'citta', label: 'Città' },
    { id: 'eventi', label: 'Eventi tracciati' },
];

/**
 * "Analisi": how the marketplace behaves in a period, read as a story:
 * who arrives, what they look for, how a request becomes a session, who
 * comes back, which trainers and which cities (App\Support\Admin\AnalyticsMetrics).
 */
export default function Analytics({ analytics }: AnalyticsProps) {
    const {
        period,
        events,
        acquisition,
        conversion,
        funnel,
        repeat,
        retention,
        trainers,
        geography,
    } = analytics;
    const step = (key: string) =>
        funnel.find((item) => item.key === key)?.count ?? 0;
    // The booking funnel follows the same requests: searches and anonymous
    // visitors are demand, not steps of it (their ratio would mislead).
    const bookingSteps = funnel.filter((item) =>
        ['requests', 'confirmed', 'completed'].includes(item.key),
    );

    return (
        <>
            <Head title="Admin · Analisi" />

            <PageToolbar
                description={
                    <>
                        {periodDescription(period)} · dati della piattaforma,
                        nessuna stima. Visite al sito e coorti mensili in{' '}
                        <Link
                            href={stats()}
                            className="font-semibold text-foreground underline-offset-4 hover:underline"
                        >
                            Statistiche 30 giorni
                        </Link>
                        .
                    </>
                }
            >
                <PeriodFilter period={period} url={analyticsPage.url()} />
            </PageToolbar>

            <SectionNav items={sections} />

            <Section
                id="acquisizione"
                title="Acquisizione"
                description="Chi si iscrive e da dove arriva."
            >
                <div className="grid gap-3 xl:grid-cols-3">
                    <AdminPanel
                        title="Nuovi iscritti"
                        aside={
                            period.bucket === 'week'
                                ? 'Per settimana'
                                : 'Per giorno'
                        }
                        className="xl:col-span-2"
                    >
                        <BarChart
                            points={seriesPoints(acquisition.series, period)}
                            unit="Iscritti"
                        />
                    </AdminPanel>
                    <AdminPanel title="Chi si iscrive">
                        <BarList rows={acquisition.byRole} />
                    </AdminPanel>
                    <AdminPanel
                        title="Canale"
                        aside="utm_source o sito di provenienza"
                    >
                        <BarList rows={acquisition.bySource} />
                    </AdminPanel>
                    <AdminPanel title="Campagne" aside="utm_campaign">
                        <BarList
                            rows={acquisition.byCampaign}
                            empty="Nessuna iscrizione da una campagna."
                        />
                    </AdminPanel>
                </div>
            </Section>

            <Section
                id="domanda"
                title="Domanda"
                description="Cosa cercano le persone e quante aprono un profilo trainer."
            >
                <StatRow
                    items={[
                        {
                            label: 'Ricerche di trainer',
                            value: formatNumber(step('searches')),
                        },
                        {
                            label: 'Persone sui profili',
                            value: formatNumber(conversion.uniqueVisitors),
                            hint: 'Persone diverse, una volta sola',
                        },
                        {
                            label: 'Visualizzazioni dei profili',
                            value: formatNumber(conversion.profileViews),
                        },
                        {
                            label: 'Da profilo a richiesta',
                            value: formatPercent(conversion.rate),
                            hint: `${formatNumber(conversion.requesters)} clienti con una richiesta`,
                        },
                    ]}
                />
                {conversion.partial && (
                    <TrackingNote since={conversion.trackedSince} />
                )}
            </Section>

            <Section
                id="funnel"
                title="Funnel delle prenotazioni"
                description="Le richieste inviate dai clienti nel periodo, seguite fino alla seduta svolta. Le sedute ancora da fare non sono svolte."
            >
                <AdminPanel>
                    <Funnel steps={bookingSteps} />
                </AdminPanel>
            </Section>

            <Section
                id="fidelizzazione"
                title="Fidelizzazione"
                description="Chi torna: rispetto al periodo precedente della stessa durata."
            >
                <StatRow
                    items={[
                        {
                            label: 'Repeat Booking Rate',
                            value: formatPercent(repeat.rate),
                            hint: `${of(repeat.repeat, repeat.clients)} clienti con almeno 2 sedute`,
                        },
                        {
                            label: 'Riprenotano dopo una seduta',
                            value: formatPercent(retention.rebooking.rate),
                            hint: `${of(retention.rebooking.back, retention.rebooking.base)} clienti`,
                        },
                        {
                            label: 'Clienti che tornano',
                            value: formatPercent(retention.clients.rate),
                            hint: `${of(retention.clients.back, retention.clients.base)} attivi prima`,
                        },
                        {
                            label: 'Trainer che tornano',
                            value: formatPercent(retention.trainers.rate),
                            hint: `${of(retention.trainers.back, retention.trainers.base)} attivi prima`,
                        },
                    ]}
                />
            </Section>

            <Section
                id="trainer"
                title="Performance dei trainer"
                description="I primi 20 per sedute svolte nel periodo."
            >
                <div className={table.wrap}>
                    {trainers.length === 0 ? (
                        <p className={table.empty}>
                            Nessuna richiesta né seduta nel periodo.
                        </p>
                    ) : (
                        <table className={`${table.table} min-w-220`}>
                            <thead className={table.head}>
                                <tr>
                                    <th scope="col" className={table.th}>
                                        Trainer
                                    </th>
                                    <th scope="col" className={table.thNum}>
                                        Persone sul profilo
                                    </th>
                                    <th scope="col" className={table.thNum}>
                                        Richieste
                                    </th>
                                    <th scope="col" className={table.thNum}>
                                        Conversione
                                    </th>
                                    <th scope="col" className={table.thNum}>
                                        Accettate
                                    </th>
                                    <th scope="col" className={table.thNum}>
                                        Sedute
                                    </th>
                                    <th scope="col" className={table.thNum}>
                                        GMV
                                    </th>
                                    <th scope="col" className={table.thNum}>
                                        Voto
                                    </th>
                                    <th scope="col" className={table.thNum}>
                                        Risponde in
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                {trainers.map((trainer) => (
                                    <tr key={trainer.id} className={table.row}>
                                        <td className={table.td}>
                                            <span className="flex flex-col">
                                                <span className="font-semibold">
                                                    {trainer.name}
                                                </span>
                                                <span className="text-xs text-muted-foreground">
                                                    {trainer.city ??
                                                        'Solo online'}
                                                </span>
                                            </span>
                                        </td>
                                        <td className={table.tdNum}>
                                            {formatNumber(trainer.visitors)}
                                        </td>
                                        <td className={table.tdNum}>
                                            {formatNumber(trainer.requests)}
                                        </td>
                                        <td className={table.tdNum}>
                                            {formatPercent(trainer.conversion)}
                                        </td>
                                        <td className={table.tdNum}>
                                            {formatPercent(
                                                trainer.acceptanceRate,
                                            )}
                                        </td>
                                        <td className={table.tdNum}>
                                            {formatNumber(trainer.sessions)}
                                        </td>
                                        <td
                                            className={`${table.tdNum} font-semibold`}
                                        >
                                            {formatPrice(trainer.gmvCents)}
                                        </td>
                                        <td className={table.tdNum}>
                                            {trainer.rating === null
                                                ? '—'
                                                : `${formatRating(trainer.rating)} (${trainer.ratingCount})`}
                                        </td>
                                        <td className={table.tdNum}>
                                            {formatMinutes(
                                                trainer.responseMinutes,
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                </div>
            </Section>

            <Section
                id="citta"
                title="Distribuzione geografica della domanda"
                description="Ricerche per città cercata; richieste e sedute per città del trainer. Le ricerche senza risultati dicono dove mancano trainer."
            >
                <div className={table.wrap}>
                    {geography.length === 0 ? (
                        <p className={table.empty}>
                            Nessuna ricerca né prenotazione con una città nel
                            periodo.
                        </p>
                    ) : (
                        <table className={`${table.table} min-w-160`}>
                            <thead className={table.head}>
                                <tr>
                                    <th scope="col" className={table.th}>
                                        Città
                                    </th>
                                    <th scope="col" className={table.thNum}>
                                        Ricerche
                                    </th>
                                    <th scope="col" className={table.thNum}>
                                        Senza risultati
                                    </th>
                                    <th scope="col" className={table.thNum}>
                                        Richieste
                                    </th>
                                    <th scope="col" className={table.thNum}>
                                        Sedute svolte
                                    </th>
                                    <th scope="col" className={table.thNum}>
                                        Trainer visibili oggi
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                {geography.map((row) => (
                                    <tr key={row.city} className={table.row}>
                                        <td
                                            className={`${table.td} font-semibold`}
                                        >
                                            {row.city}
                                        </td>
                                        <td className={table.tdNum}>
                                            {formatNumber(row.searches)}
                                        </td>
                                        <td className={table.tdNum}>
                                            {formatNumber(row.emptySearches)}
                                            {row.searches > 0 && (
                                                <span className="text-muted-foreground">
                                                    {' '}
                                                    ·{' '}
                                                    {formatPercent(
                                                        row.emptySearches /
                                                            row.searches,
                                                        0,
                                                    )}
                                                </span>
                                            )}
                                        </td>
                                        <td className={table.tdNum}>
                                            {formatNumber(row.requests)}
                                        </td>
                                        <td className={table.tdNum}>
                                            {formatNumber(row.sessions)}
                                        </td>
                                        <td className={table.tdNum}>
                                            {formatNumber(row.trainers)}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                </div>
            </Section>

            <Section
                id="eventi"
                title="Eventi tracciati"
                description="Gli eventi del marketplace, registrati dal server nel momento in cui accadono."
            >
                <div className={table.wrap}>
                    <table className={`${table.table} min-w-160`}>
                        <thead className={table.head}>
                            <tr>
                                <th scope="col" className={table.th}>
                                    Evento
                                </th>
                                <th scope="col" className={table.th}>
                                    Nome tecnico
                                </th>
                                <th scope="col" className={table.thNum}>
                                    Periodo
                                </th>
                                <th scope="col" className={table.thNum}>
                                    Precedente
                                </th>
                                <th scope="col" className={table.thNum}>
                                    Variazione
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {events.map((event) => (
                                <tr key={event.event} className={table.row}>
                                    <td className={table.td}>{event.label}</td>
                                    <td className={table.td}>
                                        <code className="text-xs text-muted-foreground">
                                            {event.event}
                                        </code>
                                    </td>
                                    <td
                                        className={`${table.tdNum} font-semibold`}
                                    >
                                        {formatNumber(event.count)}
                                    </td>
                                    <td
                                        className={`${table.tdNum} text-muted-foreground`}
                                    >
                                        {formatNumber(event.previous)}
                                    </td>
                                    <td
                                        className={`${table.tdNum} text-muted-foreground`}
                                    >
                                        {change(event.count, event.previous)}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </Section>
        </>
    );
}

Analytics.layout = { section: 'analytics' };
