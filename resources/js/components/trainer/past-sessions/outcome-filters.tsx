import { router } from '@inertiajs/react';
import { ChevronDown } from 'lucide-react';
import ChoiceSelect from '@/components/mp/choice-select';
import { pastSessions } from '@/routes/trainer';
import type { PastSessionCounts, PastSessionFilter } from '@/types';

/** The filters in order, with their `?esito=` (none for "Tutte"). */
const FILTERS: { value: PastSessionFilter; label: string; esito?: string }[] = [
    { value: 'all', label: 'Tutte' },
    { value: 'done', label: 'Fatte', esito: 'effettuate' },
    { value: 'missed', label: 'Saltate', esito: 'saltate' },
];

/** "/trainer/sedute-passate?esito=saltate&pagina=2": a page of a filter (the first without `pagina`). */
export function filterUrl(filter: PastSessionFilter, pagina?: number): string {
    const esito = FILTERS.find((item) => item.value === filter)?.esito;

    return pastSessions.url({
        query: { ...(esito && { esito }), ...(pagina && { pagina }) },
    });
}

/**
 * The filter of "Sedute passate" (design "Trainer · Sedute passate ·
 * nuovo"): "Tutte", "Fatte", "Saltate" with how many sessions each, in a
 * menu. The server filters every page (and the filter stays in the URL).
 */
export default function OutcomeFilters({
    current,
    counts,
}: {
    current: PastSessionFilter;
    counts: PastSessionCounts;
}) {
    const label =
        FILTERS.find((filter) => filter.value === current)?.label ?? 'Tutte';

    return (
        <ChoiceSelect
            aria-label={`Filtra sedute: ${label}`}
            value={current}
            options={FILTERS.map((filter) => ({
                value: filter.value,
                label: filter.label,
                count: counts[filter.value],
            }))}
            onChange={(value) =>
                value !== current &&
                router.get(filterUrl(value), {}, { preserveScroll: true })
            }
            className="h-12 min-w-33 justify-between gap-3 pr-3.5 pl-4"
        >
            {label}
            <ChevronDown aria-hidden="true" className="size-4.5" />
        </ChoiceSelect>
    );
}
