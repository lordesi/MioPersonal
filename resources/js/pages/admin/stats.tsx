import { Head } from '@inertiajs/react';
import AdminPanel from '@/components/admin/admin-panel';
import {
    BarChart,
    BarList,
    CohortTable,
    Delta,
    Funnel,
    KpiTile,
    LineChart,
    formatDay,
    formatMonth,
    formatNumber,
} from '@/components/admin/stats-charts';
import { useFeatures } from '@/lib/features';
import { formatPercent, formatPrice } from '@/lib/format';

type Count = { source: string; count: number };
type Step = { label: string; count: number };

/** The props of App\Support\AdminStats::all(). */
/** `count` of `base` do something; `rate` is null without a base. */
type Share = { count: number; base: number; rate: number | null };

type Stats = {
    /** First day of the activity history (Y-m-d), null before any. */
    since: string | null;
    /** False when Cloudflare's visits are missing (no keys, or no answer). */
    traffic: boolean;
    kpis: {
        key: string;
        label: string;
        /** Null: Cloudflare's number is missing. */
        value: number | null;
        previous: number | null;
        format: 'number' | 'cents';
    }[];
    daily: {
        day: string;
        visits: number;
        pageViews: number;
        signups: number;
        requests: number;
    }[];
    monthly: {
        month: string;
        visits: number;
        clients: number;
        trainers: number;
        activeClients: number;
        activeTrainers: number;
        requests: number;
        sessions: number;
        gmvCents: number;
    }[];
    channels: { visits: Count[]; signups: Count[] };
    funnel: Step[];
    /** The path of a booking and the two numbers the team steers by. */
    journey: {
        /** Rome weeks from Monday (Y-m-d), the oldest first. */
        weeks: { week: string; total: number; fromSeries: number }[];
        cities: { city: string; weeks: number[]; total: number }[];
        steps: Step[];
        rebooking: {
            eligible: number;
            rebooked: number;
            rate: number | null;
            withSeries: number;
        };
        noShowRate: number | null;
        seriesShare: number | null;
        seriesActive: number;
    };
    /** The client's "Panoramica", last 30 days. */
    overview: {
        loggingWithTrainer: Share;
        loggingWithoutTrainer: Share;
        sharing: Share;
        notes: number;
        rebookSharing: Share;
        rebookOthers: Share;
    };
    cohorts: { month: string; size: number; retention: (number | null)[] }[];
    churn: {
        month: string;
        clients: number | null;
        trainers: number | null;
        clientsBase: number;
        trainersBase: number;
    }[];
    marketplace: {
        trainers: Step[];
        responseHoursMedian: number | null;
        acceptanceRate: number | null;
        viewToRequestRate: number | null;
        repeatRate: number | null;
        clientsWithSession: number;
        cities: Count[];
    };
    demand: {
        searches: number;
        emptyRate: number | null;
        empty: Count[];
        cities: Count[];
        /** Sessions confirmed in the last 30 days, by kind and duration. */
        services: Count[];
    };
    gyms: {
        supply: Step[];
        /** Gym profiles opened, last 30 days. */
        views: number;
        searches: number;
        emptyRate: number | null;
        searchCities: Count[];
        /** Published gyms by city. */
        cities: Count[];
        acceptedLinks: number;
        pendingLinks: number;
        topViewed: Count[];
    };
};

/** Channels as people say them. */
const channelNames: Record<string, string> = {
    direct: 'Diretto (link salvato, scritto a mano, app)',
    google: 'Google',
    instagram: 'Instagram',
    facebook: 'Facebook',
    tiktok: 'TikTok',
    whatsapp: 'WhatsApp',
    linkedin: 'LinkedIn',
    x: 'X (Twitter)',
    sconosciuto: 'Non registrato (prima del 6 novembre 2026)',
};

const channel = (rows: Count[]) =>
    rows.map((row) => ({
        ...row,
        source: channelNames[row.source] ?? row.source,
    }));

const euros = (cents: number) => formatPrice(cents);

/**
 * "Statistiche" (AdminStatsController): growth, traffic and channels,
 * funnel, retention and churn, marketplace and demand. Activity and searches
 * are collected since `since`: the earlier months show 0 for them. The
 * visits are Cloudflare's (App\Support\CloudflareAnalytics), 6 months back.
 */
export default function AdminStats({ stats }: { stats: Stats }) {
    const daily = (key: 'visits' | 'pageViews' | 'signups' | 'requests') =>
        stats.daily.map((day) => ({
            label: formatDay(day.day),
            value: day[key],
        }));
    const monthly = (key: keyof Omit<Stats['monthly'][number], 'month'>) =>
        stats.monthly.map((month) => ({
            label: formatMonth(month.month),
            value: month[key],
        }));
    const hours = stats.marketplace.responseHoursMedian;
    const journey = stats.journey;
    const thisWeek = journey.weeks.at(-1);
    const lastWeeks = journey.weeks.slice(-4);
    const features = useFeatures();

    return (
        <>
            <Head title="Admin · Statistiche" />

            <p className="text-sm text-muted-foreground">
                Ultimi 30 giorni, confrontati con i 30 prima. Utenti attivi,
                ricerche e provenienza degli iscritti si raccolgono{' '}
                {stats.since
                    ? `dal ${formatDay(stats.since)} ${stats.since.slice(0, 4)}`
                    : 'da quando arriva il primo utente'}
                : prima di allora valgono 0. Le visite al sito sono di
                Cloudflare Web Analytics: solo browser veri, senza bot, per gli
                ultimi 6 mesi.
            </p>

            {!stats.traffic && (
                <p
                    role="status"
                    className="rounded-[14px] border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100"
                >
                    Dati di Cloudflare non disponibili: visite e pagine viste
                    mancano. Controlla le chiavi CLOUDFLARE_* nel .env o riprova
                    tra un minuto.
                </p>
            )}

            <section
                aria-label="Numeri principali"
                className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5"
            >
                {stats.kpis.map((kpi) => (
                    <KpiTile
                        key={kpi.key}
                        label={kpi.label}
                        value={
                            kpi.value === null
                                ? '—'
                                : kpi.format === 'cents'
                                  ? euros(kpi.value)
                                  : formatNumber(kpi.value)
                        }
                        detail={
                            kpi.value === null ? (
                                <span className="text-xs text-muted-foreground">
                                    Dato non disponibile
                                </span>
                            ) : (
                                <Delta
                                    value={kpi.value}
                                    previous={kpi.previous}
                                />
                            )
                        }
                    />
                ))}
            </section>

            <h2 className="mt-3 text-lg font-bold tracking-tight">Traffico</h2>
            <div className="grid gap-3 lg:grid-cols-2">
                <AdminPanel
                    title="Visite al sito al giorno"
                    aside="Ultimi 30 giorni"
                >
                    <LineChart points={daily('visits')} unit="Visite" />
                </AdminPanel>
                <AdminPanel
                    title="Nuovi iscritti al giorno"
                    aside="Clienti e trainer"
                >
                    <BarChart points={daily('signups')} unit="Iscritti" />
                </AdminPanel>
                <AdminPanel
                    title="Da dove arrivano le visite"
                    aside="Ultimi 30 giorni"
                >
                    <BarList rows={channel(stats.channels.visits)} />
                </AdminPanel>
                <AdminPanel
                    title="Da dove arrivano gli iscritti"
                    aside="Ultimi 30 giorni"
                >
                    <BarList rows={channel(stats.channels.signups)} />
                </AdminPanel>
            </div>

            <h2 className="mt-3 text-lg font-bold tracking-tight">Crescita</h2>
            <div className="grid gap-3 lg:grid-cols-2 2xl:grid-cols-3">
                <AdminPanel
                    title="Visite al sito al mese"
                    aside="Ultimi 6 mesi (Cloudflare)"
                >
                    <BarChart points={monthly('visits')} unit="Visite" />
                </AdminPanel>
                <AdminPanel
                    title="Nuovi clienti al mese"
                    aside="Ultimi 12 mesi"
                >
                    <BarChart points={monthly('clients')} unit="Clienti" />
                </AdminPanel>
                <AdminPanel
                    title="Nuovi trainer al mese"
                    aside="Ultimi 12 mesi"
                >
                    <BarChart points={monthly('trainers')} unit="Trainer" />
                </AdminPanel>
                <AdminPanel
                    title="Clienti attivi al mese"
                    aside="Hanno usato l’app nel mese"
                >
                    <BarChart
                        points={monthly('activeClients')}
                        unit="Clienti attivi"
                    />
                </AdminPanel>
                <AdminPanel
                    title="Trainer attivi al mese"
                    aside="Hanno usato l’app nel mese"
                >
                    <BarChart
                        points={monthly('activeTrainers')}
                        unit="Trainer attivi"
                    />
                </AdminPanel>
                <AdminPanel
                    title="Sedute svolte al mese"
                    aside="Confermate e non saltate"
                >
                    <BarChart points={monthly('sessions')} unit="Sedute" />
                </AdminPanel>
                <AdminPanel
                    title="Valore delle sedute svolte"
                    aside="Prezzi indicati dai trainer"
                >
                    <BarChart
                        points={monthly('gmvCents')}
                        unit="Valore"
                        format={euros}
                    />
                </AdminPanel>
            </div>

            <h2 className="mt-3 text-lg font-bold tracking-tight">
                Il percorso di una seduta
            </h2>
            <section
                aria-label="Indicatori del percorso"
                className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
            >
                <KpiTile
                    label="Clienti che riprenotano entro 30 giorni"
                    value={formatPercent(journey.rebooking.rate)}
                    detail={
                        <span className="text-xs text-muted-foreground">
                            {journey.rebooking.eligible === 0
                                ? 'Servono clienti con la prima seduta fatta 30–120 giorni fa'
                                : `${formatNumber(journey.rebooking.rebooked)} su ${formatNumber(journey.rebooking.eligible)}, prima seduta tra 30 e 120 giorni fa`}
                            {journey.rebooking.withSeries > 0 &&
                                ` · ${formatNumber(journey.rebooking.withSeries)} con sedute fisse, esclusi`}
                        </span>
                    }
                />
                <KpiTile
                    label="Sedute svolte questa settimana"
                    value={formatNumber(thisWeek?.total ?? 0)}
                    detail={
                        <span className="text-xs text-muted-foreground">
                            Da lunedì
                            {thisWeek && thisWeek.fromSeries > 0
                                ? `, di cui ${formatNumber(thisWeek.fromSeries)} da sedute fisse`
                                : ''}
                        </span>
                    }
                />
                <KpiTile
                    label="Sedute saltate dal cliente"
                    value={formatPercent(journey.noShowRate)}
                    detail={
                        <span className="text-xs text-muted-foreground">
                            Sulle sedute finite negli ultimi 30 giorni
                        </span>
                    }
                />
                <KpiTile
                    label="Sedute da «sedute fisse»"
                    value={formatPercent(journey.seriesShare)}
                    detail={
                        <span className="text-xs text-muted-foreground">
                            Sulle svolte in 30 giorni ·{' '}
                            {formatNumber(journey.seriesActive)}{' '}
                            {journey.seriesActive === 1
                                ? 'regola attiva'
                                : 'regole attive'}
                        </span>
                    }
                />
            </section>
            <div className="grid gap-3 lg:grid-cols-2">
                <AdminPanel
                    title="Sedute svolte a settimana"
                    aside="Ultime 12 settimane, da lunedì"
                >
                    <BarChart
                        points={journey.weeks.map((week) => ({
                            label: formatDay(week.week),
                            value: week.total,
                        }))}
                        unit="Sedute"
                    />
                </AdminPanel>
                <AdminPanel
                    title="Dalla ricerca alla recensione"
                    aside="Ultimi 30 giorni"
                >
                    <Funnel steps={journey.steps} />
                </AdminPanel>
                <AdminPanel
                    title="Sedute svolte per città"
                    aside="Città del trainer, ultime 4 settimane"
                    className="lg:col-span-2"
                >
                    <CityWeeks
                        rows={journey.cities}
                        weeks={lastWeeks.map((week) => week.week)}
                    />
                </AdminPanel>
            </div>

            <h2 className="mt-3 text-lg font-bold tracking-tight">
                Panoramica dei clienti
            </h2>
            <section
                aria-label="Indicatori della Panoramica dei clienti"
                className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
            >
                <KpiTile
                    label="Segnano allenamenti, con un trainer"
                    value={formatPercent(
                        stats.overview.loggingWithTrainer.rate,
                    )}
                    detail={
                        <ShareDetail
                            share={stats.overview.loggingWithTrainer}
                            of="clienti attivi con una seduta"
                        />
                    }
                />
                <KpiTile
                    label="Segnano allenamenti, senza trainer"
                    value={formatPercent(
                        stats.overview.loggingWithoutTrainer.rate,
                    )}
                    detail={
                        <ShareDetail
                            share={stats.overview.loggingWithoutTrainer}
                            of="clienti attivi senza sedute"
                        />
                    }
                />
                <KpiTile
                    label="Condividono i progressi"
                    value={formatPercent(stats.overview.sharing.rate)}
                    detail={
                        <span className="text-xs text-muted-foreground">
                            {formatNumber(stats.overview.sharing.count)} su{' '}
                            {formatNumber(stats.overview.sharing.base)} con una
                            seduta · {formatNumber(stats.overview.notes)}{' '}
                            {stats.overview.notes === 1
                                ? 'nota dei trainer'
                                : 'note dei trainer'}
                        </span>
                    }
                />
                <KpiTile
                    label="Riprenotano: chi condivide e gli altri"
                    value={`${formatPercent(stats.overview.rebookSharing.rate)} · ${formatPercent(stats.overview.rebookOthers.rate)}`}
                    detail={
                        <span className="text-xs text-muted-foreground">
                            Con una seduta prima dei 30 giorni, prenotano di
                            nuovo nei 30 giorni (
                            {formatNumber(stats.overview.rebookSharing.base)} e{' '}
                            {formatNumber(stats.overview.rebookOthers.base)}{' '}
                            clienti)
                        </span>
                    }
                />
            </section>
            <h2 className="mt-3 text-lg font-bold tracking-tight">
                Conversione e fidelizzazione
            </h2>
            <div className="grid gap-3 lg:grid-cols-2">
                <AdminPanel
                    title="Dalla visita alla seduta"
                    aside="Ultimi 30 giorni"
                >
                    <Funnel steps={stats.funnel} />
                </AdminPanel>
                <AdminPanel title="Churn mensile" aside="Mesi completi">
                    <ChurnTable rows={stats.churn} />
                </AdminPanel>
                <AdminPanel
                    title="Retention dei clienti per mese di iscrizione"
                    className="lg:col-span-2"
                >
                    <CohortTable cohorts={stats.cohorts} />
                </AdminPanel>
            </div>

            <h2 className="mt-3 text-lg font-bold tracking-tight">
                Marketplace
            </h2>
            <section
                aria-label="Indicatori del marketplace"
                className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
            >
                <KpiTile
                    label="Tempo di risposta dei trainer"
                    value={
                        hours === null
                            ? '—'
                            : `${new Intl.NumberFormat('it-IT', { maximumFractionDigits: 1 }).format(hours)} h`
                    }
                    detail={
                        <span className="text-xs text-muted-foreground">
                            Mediana, ultimi 30 giorni
                        </span>
                    }
                />
                <KpiTile
                    label="Richieste accettate"
                    value={formatPercent(stats.marketplace.acceptanceRate)}
                    detail={
                        <span className="text-xs text-muted-foreground">
                            Sulle richieste con un esito
                        </span>
                    }
                />
                <KpiTile
                    label="Da visitatore del profilo a richiesta"
                    value={formatPercent(stats.marketplace.viewToRequestRate)}
                    detail={
                        <span className="text-xs text-muted-foreground">
                            Richieste per visitatore, 30 giorni
                        </span>
                    }
                />
                <KpiTile
                    label="Clienti che tornano"
                    value={formatPercent(stats.marketplace.repeatRate)}
                    detail={
                        <span className="text-xs text-muted-foreground">
                            Almeno 2 sedute, su{' '}
                            {formatNumber(stats.marketplace.clientsWithSession)}{' '}
                            con una seduta
                        </span>
                    }
                />
            </section>
            <div className="grid gap-3 lg:grid-cols-2">
                <AdminPanel title="Trainer" aside="Oggi">
                    <Funnel steps={stats.marketplace.trainers} rates={false} />
                </AdminPanel>
                <AdminPanel
                    title="Trainer visibili per città"
                    aside="Città principale e altre"
                >
                    <BarList rows={stats.marketplace.cities} />
                </AdminPanel>
            </div>

            <h2 className="mt-3 text-lg font-bold tracking-tight">
                Domanda di trainer
            </h2>
            <div className="grid gap-3 lg:grid-cols-2">
                <AdminPanel
                    title="Ricerche senza risultati"
                    aside={`${formatPercent(stats.demand.emptyRate)} di ${formatNumber(stats.demand.searches)} ricerche`}
                >
                    <BarList
                        rows={stats.demand.empty}
                        empty="Nessuna ricerca senza risultati negli ultimi 30 giorni."
                    />
                </AdminPanel>
                <AdminPanel title="Città più cercate" aside="Ultimi 30 giorni">
                    <BarList rows={stats.demand.cities} />
                </AdminPanel>
                <AdminPanel
                    title="Servizi più prenotati"
                    aside="Sedute confermate, ultimi 30 giorni"
                >
                    <BarList
                        rows={stats.demand.services}
                        empty="Nessuna seduta confermata negli ultimi 30 giorni."
                    />
                </AdminPanel>
            </div>

            {features.gyms && <GymStats gyms={stats.gyms} />}
        </>
    );
}

/** "Palestre": only while the gyms are switched on (lib/features.ts). */
function GymStats({ gyms }: { gyms: Stats['gyms'] }) {
    const stats = { gyms };

    return (
        <>
            <h2 className="mt-3 text-lg font-bold tracking-tight">Palestre</h2>
            <section
                aria-label="Indicatori delle palestre"
                className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
            >
                <KpiTile
                    label="Visitatori dei profili delle palestre"
                    value={formatNumber(stats.gyms.views)}
                    detail={
                        <span className="text-xs text-muted-foreground">
                            Ultimi 30 giorni
                        </span>
                    }
                />
                <KpiTile
                    label="Ricerche di palestre"
                    value={formatNumber(stats.gyms.searches)}
                    detail={
                        <span className="text-xs text-muted-foreground">
                            Ultimi 30 giorni
                        </span>
                    }
                />
                <KpiTile
                    label="Ricerche senza risultati"
                    value={formatPercent(stats.gyms.emptyRate)}
                    detail={
                        <span className="text-xs text-muted-foreground">
                            Sulle ricerche di palestre
                        </span>
                    }
                />
                <KpiTile
                    label="Trainer collegati"
                    value={formatNumber(stats.gyms.acceptedLinks)}
                    detail={
                        <span className="text-xs text-muted-foreground">
                            {formatNumber(stats.gyms.pendingLinks)} richieste in
                            attesa
                        </span>
                    }
                />
            </section>
            <div className="grid gap-3 lg:grid-cols-2">
                <AdminPanel title="Palestre" aside="Oggi">
                    <Funnel steps={stats.gyms.supply} rates={false} />
                </AdminPanel>
                <AdminPanel title="Palestre visibili per città" aside="Oggi">
                    <BarList
                        rows={stats.gyms.cities}
                        empty="Nessuna palestra visibile."
                    />
                </AdminPanel>
                <AdminPanel
                    title="Palestre più visitate"
                    aside="Ultimi 30 giorni"
                >
                    <BarList
                        rows={stats.gyms.topViewed}
                        empty="Nessuna visita negli ultimi 30 giorni."
                    />
                </AdminPanel>
                <AdminPanel
                    title="Città più cercate (palestre)"
                    aside="Ultimi 30 giorni"
                >
                    <BarList
                        rows={stats.gyms.searchCities}
                        empty="Nessuna ricerca negli ultimi 30 giorni."
                    />
                </AdminPanel>
            </div>
        </>
    );
}

/** Of the users active the month before, the share that didn't come back. */
/** "12 su 40 clienti attivi con una seduta, ultimi 30 giorni". */
function ShareDetail({ share, of }: { share: Share; of: string }) {
    return (
        <span className="text-xs text-muted-foreground">
            {formatNumber(share.count)} su {formatNumber(share.base)} {of},
            ultimi 30 giorni
        </span>
    );
}

function ChurnTable({ rows }: { rows: Stats['churn'] }) {
    return (
        <div className="flex flex-col gap-2">
            <table className="w-full text-left text-[13px] tabular-nums">
                <thead className="text-muted-foreground">
                    <tr>
                        <th className="py-1.5 font-medium">Mese</th>
                        <th className="py-1.5 text-right font-medium">
                            Clienti
                        </th>
                        <th className="py-1.5 text-right font-medium">
                            Trainer
                        </th>
                    </tr>
                </thead>
                <tbody>
                    {rows.map((row) => (
                        <tr key={row.month} className="border-t">
                            <th className="py-1.5 font-medium capitalize">
                                {formatMonth(row.month, true)}
                            </th>
                            <td className="py-1.5 text-right">
                                {formatPercent(row.clients)}{' '}
                                <span className="text-muted-foreground">
                                    su {formatNumber(row.clientsBase)}
                                </span>
                            </td>
                            <td className="py-1.5 text-right">
                                {formatPercent(row.trainers)}{' '}
                                <span className="text-muted-foreground">
                                    su {formatNumber(row.trainersBase)}
                                </span>
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
            <p className="text-xs text-muted-foreground">
                Di chi ha usato MioPersonal nel mese prima, la quota che non è
                tornata nel mese indicato. «—» quando non c’era nessuno.
            </p>
        </div>
    );
}

AdminStats.layout = { section: 'stats' };

/** Sessions done each week in the cities with the most: one row each. */
function CityWeeks({
    rows,
    weeks,
}: {
    rows: Stats['journey']['cities'];
    weeks: string[];
}) {
    if (rows.length === 0) {
        return (
            <p className="text-sm text-muted-foreground">
                Ancora nessuna seduta svolta in queste settimane.
            </p>
        );
    }

    return (
        <div className="overflow-x-auto">
            <table className="w-full text-sm">
                <thead>
                    <tr className="text-left text-xs text-muted-foreground">
                        <th className="py-1.5 pr-3 font-medium">Città</th>
                        {weeks.map((week) => (
                            <th
                                key={week}
                                className="px-2 py-1.5 text-right font-medium"
                            >
                                {formatDay(week)}
                            </th>
                        ))}
                        <th className="py-1.5 pl-2 text-right font-medium">
                            Totale
                        </th>
                    </tr>
                </thead>
                <tbody>
                    {rows.map((row) => (
                        <tr key={row.city} className="border-t">
                            <th className="py-1.5 pr-3 text-left font-medium">
                                {row.city}
                            </th>
                            {row.weeks.map((count, index) => (
                                <td
                                    key={weeks[index]}
                                    className="px-2 py-1.5 text-right tabular-nums"
                                >
                                    {formatNumber(count)}
                                </td>
                            ))}
                            <td className="py-1.5 pl-2 text-right font-semibold tabular-nums">
                                {formatNumber(row.total)}
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}
