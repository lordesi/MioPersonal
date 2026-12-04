import { Link } from '@inertiajs/react';
import { formatDay, formatNumber } from '@/components/admin/stats-charts';
import type { Point } from '@/components/admin/stats-charts';
import { formatPercent, formatPrice } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { AdminKpi, AdminPeriod, AdminSeriesPoint } from '@/types';

/** A value as its tile says: number, euros (from cents) or percentage. */
export function formatMetric(
    value: number | null,
    format: AdminKpi['format'],
): string {
    if (value === null) {
        return '—';
    }

    if (format === 'cents') {
        return formatPrice(value);
    }

    return format === 'percent' ? formatPercent(value) : formatNumber(value);
}

/** "14 nov – 20 nov", "Oggi". */
export function periodLabel(period: AdminPeriod): string {
    if (period.days === 1) {
        return period.key === 'oggi' ? 'Oggi' : formatDay(period.from);
    }

    return `${formatDay(period.from)} – ${formatDay(period.to)}`;
}

/** "14 nov – 20 nov · confronto con i 7 giorni prima". */
export function periodDescription(period: AdminPeriod): string {
    return `${periodLabel(period)} · confronto con ${period.days === 1 ? 'il giorno prima' : `i ${period.days} giorni prima`}`;
}

/** The query string of a period, to keep it when going to another page. */
export function periodQuery(period: AdminPeriod): Record<string, string> {
    return period.key === 'personalizzato'
        ? { periodo: period.key, dal: period.from, al: period.to }
        : { periodo: period.key };
}

/** The points of a chart, labelled by day or by week ("sett. 9 nov"). */
export function seriesPoints(
    series: AdminSeriesPoint[],
    period: AdminPeriod,
): Point[] {
    return series.map((point) => ({
        label:
            period.bucket === 'week'
                ? `sett. ${formatDay(point.bucket)}`
                : formatDay(point.bucket),
        value: point.value,
    }));
}

/**
 * "▲ 12%" in a neutral badge, and "vs periodo precedente" in words: the
 * direction is in the arrow and the sign, never in a color. A rate compares
 * in points ("+3 pt"), not as a percentage of itself.
 */
export function Comparison({ kpi }: { kpi: AdminKpi }) {
    const { value, previous, format } = kpi;
    const badge =
        'inline-flex h-5 items-center rounded-md border px-1.5 text-[11px] font-semibold tabular-nums';

    if (value === null || previous === null) {
        return (
            <span className="text-xs text-muted-foreground">
                Nessun confronto
            </span>
        );
    }

    let text: string;

    if (format === 'percent') {
        const points = Math.round((value - previous) * 1000) / 10;
        text = `${points > 0 ? '▲ +' : points < 0 ? '▼ ' : '= '}${points.toLocaleString('it-IT')} pt`;
    } else if (previous === 0) {
        text = value === 0 ? '= 0' : '▲ da 0';
    } else {
        const change = (value - previous) / previous;
        text = `${change > 0 ? '▲ +' : change < 0 ? '▼ ' : '= '}${formatPercent(change)}`;
    }

    return (
        <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <span className={badge}>{text}</span>
            <span className="tabular-nums">
                prima {formatMetric(previous, format)}
            </span>
        </span>
    );
}

/**
 * A number of the period. With `onSelect` it is a button that shows its
 * chart below (the selected one has a dark border).
 */
export function MetricTile({
    kpi,
    selected = false,
    onSelect,
}: {
    kpi: AdminKpi;
    selected?: boolean;
    onSelect?: () => void;
}) {
    const body = (
        <>
            <span className="text-[13px] font-medium text-muted-foreground">
                {kpi.label}
            </span>
            <span className="text-[26px] leading-8 font-semibold tracking-tight tabular-nums">
                {formatMetric(kpi.value, kpi.format)}
            </span>
            <Comparison kpi={kpi} />
            <span className="mt-1 text-xs leading-snug text-muted-foreground">
                {kpi.hint}
            </span>
        </>
    );
    const className = cn(
        'flex flex-col items-start gap-1.5 rounded-xl border bg-card p-4 text-left',
        onSelect &&
            'cursor-pointer transition-colors hover:border-foreground/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground',
        selected && 'border-foreground ring-1 ring-foreground',
    );

    return onSelect ? (
        <button
            type="button"
            aria-pressed={selected}
            onClick={onSelect}
            className={className}
        >
            {body}
        </button>
    ) : (
        <div className={className}>{body}</div>
    );
}

/** The tiles of a group, four in a row on wide screens. */
export function MetricTiles({ kpis }: { kpis: AdminKpi[] }) {
    return (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {kpis.map((kpi) => (
                <MetricTile key={kpi.key} kpi={kpi} />
            ))}
        </div>
    );
}

/** Prev / next of a paged list, with "Pagina 2 di 5 · 120 in tutto". */
export function Pager({
    page,
}: {
    page: {
        currentPage: number;
        lastPage: number;
        total: number;
        prevUrl: string | null;
        nextUrl: string | null;
    };
}) {
    if (page.lastPage <= 1) {
        return null;
    }

    const link =
        'rounded-lg border bg-card px-3 py-1.5 text-[13px] font-semibold hover:bg-accent';

    return (
        <nav
            aria-label="Pagine"
            className="flex items-center justify-between gap-3 text-sm"
        >
            <span className="text-muted-foreground tabular-nums">
                Pagina {page.currentPage} di {page.lastPage} ·{' '}
                {formatNumber(page.total)} in tutto
            </span>
            <span className="flex gap-2">
                {page.prevUrl && (
                    <Link href={page.prevUrl} className={link}>
                        Precedente
                    </Link>
                )}
                {page.nextUrl && (
                    <Link href={page.nextUrl} className={link}>
                        Successiva
                    </Link>
                )}
            </span>
        </nav>
    );
}
