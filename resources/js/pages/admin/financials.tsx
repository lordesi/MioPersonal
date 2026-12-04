import { Head } from '@inertiajs/react';
import { useState } from 'react';
import {
    MetricTile,
    periodDescription,
    seriesPoints,
} from '@/components/admin/metric-tiles';
import {
    PageToolbar,
    Section,
    Segmented,
    StatRow,
    table,
} from '@/components/admin/page-parts';
import PeriodFilter from '@/components/admin/period-filter';
import { BarChart, formatNumber } from '@/components/admin/stats-charts';
import { formatPrice } from '@/lib/format';
import { financials as financialsPage } from '@/routes/admin';
import type { AdminKpi, AdminPeriod } from '@/types';

type FinancialsProps = {
    financials: {
        period: AdminPeriod;
        /** false: clients pay the trainers directly, nothing goes through the site. */
        paymentsOnPlatform: boolean;
        kpis: AdminKpi[];
        offPlatform: AdminKpi[];
        series: { bucket: string; gmv: number; cancelled: number }[];
        topTrainers: {
            id: number;
            name: string;
            sessions: number;
            gmvCents: number;
        }[];
    };
};

/** The revenue of the platform: its own block, not three tiles of zeros. */
const revenueKeys = ['revenue', 'commissions', 'refunds'];

/**
 * "Finanze": the value that moves on MioPersonal (GMV), what the platform
 * earns from it, and what the trainers write down off the platform
 * (App\Support\Admin\FinancialMetrics).
 */
export default function Financials({ financials }: FinancialsProps) {
    const { period, series } = financials;
    const [chart, setChart] = useState<'gmv' | 'cancelled'>('gmv');
    const value = financials.kpis.filter(
        (kpi) => !revenueKeys.includes(kpi.key),
    );
    const revenue = financials.kpis.filter((kpi) =>
        revenueKeys.includes(kpi.key),
    );

    return (
        <>
            <Head title="Admin · Finanze" />

            <PageToolbar
                description={`${periodDescription(period)} · importi ai prezzi dei trainer`}
            >
                <PeriodFilter period={period} url={financialsPage.url()} />
            </PageToolbar>

            <Section
                title="Valore delle sedute"
                description="Il GMV è il valore delle sedute ai prezzi dei trainer: non è un incasso di MioPersonal."
            >
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    {value.map((kpi) => (
                        <MetricTile key={kpi.key} kpi={kpi} />
                    ))}
                </div>
                <div className="flex flex-col gap-4 rounded-xl border bg-card p-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <h3 className="text-sm font-semibold tracking-tight">
                            {chart === 'gmv'
                                ? 'GMV delle sedute completate'
                                : 'Valore delle sedute confermate e poi annullate'}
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
                            options={[
                                { value: 'gmv', label: 'GMV' },
                                { value: 'cancelled', label: 'Annullato' },
                            ]}
                            value={chart}
                            onChange={setChart}
                        />
                    </div>
                    <BarChart
                        points={seriesPoints(
                            series.map((row) => ({
                                bucket: row.bucket,
                                value: row[chart],
                            })),
                            period,
                        )}
                        unit="Euro"
                        format={formatPrice}
                    />
                </div>
            </Section>

            <Section
                title="Ricavi della piattaforma"
                description={
                    financials.paymentsOnPlatform
                        ? 'Quello che MioPersonal incassa dai pagamenti fatti sul sito.'
                        : 'Oggi i clienti pagano i trainer direttamente (contanti, bonifico…): nessun pagamento passa da MioPersonal, quindi questi numeri sono 0 davvero, non mancanti.'
                }
            >
                <StatRow
                    items={revenue.map((kpi) => ({
                        label: kpi.label,
                        value: formatPrice(kpi.value ?? 0),
                        hint: kpi.hint,
                    }))}
                />
            </Section>

            <Section
                title="Fuori piattaforma"
                description="Quello che i trainer segnano a mano nel loro registro: non passa da MioPersonal e può essere incompleto."
            >
                <div className="grid gap-3 sm:grid-cols-2">
                    {financials.offPlatform.map((kpi) => (
                        <MetricTile key={kpi.key} kpi={kpi} />
                    ))}
                </div>
            </Section>

            <Section
                title="I trainer che muovono più valore"
                description="GMV delle sedute completate nel periodo."
            >
                <div className={table.wrap}>
                    {financials.topTrainers.length === 0 ? (
                        <p className={table.empty}>
                            Nessuna seduta completata nel periodo.
                        </p>
                    ) : (
                        <table className={table.table}>
                            <thead className={table.head}>
                                <tr>
                                    <th scope="col" className={table.th}>
                                        #
                                    </th>
                                    <th scope="col" className={table.th}>
                                        Trainer
                                    </th>
                                    <th scope="col" className={table.thNum}>
                                        Sedute
                                    </th>
                                    <th scope="col" className={table.thNum}>
                                        GMV
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                {financials.topTrainers.map(
                                    (trainer, index) => (
                                        <tr
                                            key={trainer.id}
                                            className={table.row}
                                        >
                                            <td
                                                className={`${table.td} w-10 text-muted-foreground tabular-nums`}
                                            >
                                                {index + 1}
                                            </td>
                                            <td
                                                className={`${table.td} font-semibold`}
                                            >
                                                {trainer.name}
                                            </td>
                                            <td className={table.tdNum}>
                                                {formatNumber(trainer.sessions)}
                                            </td>
                                            <td
                                                className={`${table.tdNum} font-semibold`}
                                            >
                                                {formatPrice(trainer.gmvCents)}
                                            </td>
                                        </tr>
                                    ),
                                )}
                            </tbody>
                        </table>
                    )}
                </div>
            </Section>
        </>
    );
}

Financials.layout = { section: 'financials' };
