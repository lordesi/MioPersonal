import { Head, router, usePage } from '@inertiajs/react';
import { useState } from 'react';
import FiltersSheet, { countFilters } from '@/components/mp/filters-sheet';
import CardCarousel from '@/components/mp/card-carousel';
import {
    EmptyResults,
    ResultsHeader,
    SortMenu,
    SuggestionsSection,
} from '@/components/mp/search-results';
import { FiltersButton } from '@/components/mp/search-top';
import TrainerCard from '@/components/mp/trainer-card';
import SearchPagination from '@/components/search/search-pagination';
import TrainerSearchBar from '@/components/search/trainer-search-bar';
import type { SearchDraft } from '@/components/search/trainer-search-bar';
import { resultRows } from '@/lib/result-rows';
import type { ResultRow } from '@/lib/result-rows';
import { searchUrl } from '@/lib/search';
import type { ActiveFilters, SearchFilters, SearchOption } from '@/lib/search';
import type { CityWithCoordinates, SeoData, TrainerSummary } from '@/types';

/**
 * No trainer matches every filter: similar profiles, found leaving out
 * more and more filters (TrainerSearchController::suggestions).
 * some = at least one of the chosen disciplines and goals;
 * fewer-filters = also without name, price, availability, rating…;
 * city = every trainer of the city.
 */
type Suggestions = {
    step: 'some' | 'fewer-filters' | 'city';
    trainers: TrainerSummary[];
};

/** The filters the "fewer-filters" suggestions leave out, as in the sentence. */
const minorFilterNames: Partial<Record<keyof ActiveFilters, string>> = {
    nome: 'nome',
    prezzo: 'prezzo',
    disponibilita: 'disponibilità',
    data: 'data',
    fascia: 'fascia oraria',
    valutazione: 'valutazione',
    preferiti: 'solo preferiti',
};

/** "a, b e c". */
const joinNames = (names: string[]) =>
    new Intl.ListFormat('it', { type: 'conjunction' }).format(names);

/** "Ordina": "pertinenza" = no sort in the URL, the server's own order. */
const sortOptions: {
    value: NonNullable<ActiveFilters['ordina']> | 'pertinenza';
    label: string;
}[] = [
    { value: 'pertinenza', label: 'Pertinenza' },
    { value: 'slot', label: 'Primo orario libero' },
    { value: 'prezzo', label: 'Prezzo' },
    { value: 'valutazione', label: 'Valutazione' },
];

type SearchProps = {
    /**
     * The place in the URL; null = all of Italy. slug = the path after
     * /personal-trainer/, phrase = "a Roma", "in provincia di Milano"…
     */
    city: { slug: string; name: string; phrase: string } | null;
    /** Trainers of the current page. */
    trainers: TrainerSummary[];
    /** Trainers matching the filters, on every page. */
    total: number;
    pagination: { currentPage: number; lastPage: number };
    filters: ActiveFilters;
    /** Only when nothing matches; null if not even these. */
    suggestions: Suggestions | null;
    disciplines: SearchOption[];
    goals: SearchOption[];
    /** The provincial capitals with their center, for "Usa la mia posizione". */
    cities: CityWithCoordinates[];
    /** The provinces and the regions for "Dove". */
    areas: SearchOption[];
    seo: SeoData;
};

/**
 * The trainer search (designs "Ricerca A" and "Ricerca desktop"): the search
 * "Cosa · Dove · Modalità", "Filtri" and the categories on top, then the
 * cards in rows that scroll sideways, one per discipline.
 */
export default function Search({
    city,
    trainers,
    total,
    pagination,
    filters,
    suggestions,
    disciplines,
    goals,
    cities,
    areas,
    seo,
}: SearchProps) {
    const { auth } = usePage().props;
    const [filtersOpen, setFiltersOpen] = useState(false);
    const isClient = auth?.user?.role === 'client';

    const place = city ? city.phrase : 'in Italia';
    // The search bar sets what, where and how; "Filtri" the rest.
    const { nome, ordina, disciplina, obiettivo, modalita, ...sheetFilters } =
        filters;

    // The <h1>: "5 personal trainer di Pilates a Milano", "3 personal trainer online",
    // "2 personal trainer a domicilio a Milano" (the same words as the title of the page).
    const disciplineLabel =
        disciplina.length === 1
            ? disciplines.find((option) => option.value === disciplina[0])
                  ?.label
            : undefined;
    const onlyMode = modalita.length === 1 ? modalita[0] : null;
    const how =
        onlyMode === 'online'
            ? 'online'
            : onlyMode === 'domicilio'
              ? `a domicilio ${place}`
              : place;
    const heading = `${total} personal trainer${disciplineLabel ? ` di ${disciplineLabel}` : ''} ${how}`;

    /** Reloads the page with the new filters, back to page 1. */
    const visit = (next: SearchFilters, nextCity = city?.slug ?? null) =>
        router.get(
            searchUrl(next, nextCity),
            {},
            { preserveState: true, preserveScroll: true, replace: true },
        );

    /** `nextCity` left out = same city. */
    const changeFilters = (changes: SearchFilters, nextCity?: string | null) =>
        visit({ ...filters, ...changes }, nextCity);

    // Back to all of Italy, keeping only the sort order.
    const resetFilters = () => visit({ ordina }, null);

    /** "Cerca" of the search panel: what, where and how. */
    const search = (draft: SearchDraft) =>
        changeFilters(
            {
                disciplina: draft.disciplina,
                obiettivo: draft.obiettivo,
                nome: draft.nome,
                modalita: draft.modalita,
            },
            draft.city?.slug ?? null,
        );

    /** A row of cards with the heart (for clients and guests). */
    const trainerRow = (row: ResultRow) => (
        <CardCarousel
            key={row.title ?? 'all'}
            title={row.title ?? undefined}
            subtitle={
                row.title
                    ? row.trainers.length === 1
                        ? '1 trainer'
                        : `${row.trainers.length} trainer`
                    : undefined
            }
            items={row.trainers}
            itemKey={(trainer) => trainer.href}
        >
            {(trainer) => <TrainerCard trainer={trainer} size="sm" />}
        </CardCarousel>
    );

    const filtersButton = (className: string) => (
        <FiltersButton
            count={countFilters(sheetFilters)}
            onClick={() => setFiltersOpen(true)}
            className={className}
        />
    );

    /** Under "Nessun trainer…": why the profiles below are there. */
    const emptyHint = (() => {
        switch (suggestions?.step) {
            case 'some':
                return `Nessuno ${place} ha tutto ciò che cerchi. Questi si avvicinano.`;
            case 'fewer-filters': {
                const left = Object.entries(minorFilterNames)
                    .filter(([name]) => filters[name as keyof ActiveFilters])
                    .map(([, name]) => name as string);

                return `Profili simili, senza ${left.length === 1 ? 'il filtro' : 'i filtri'} ${joinNames(left)}.`;
            }
            case 'city':
                return `Nessuno ${place} corrisponde ai filtri. Ecco gli altri trainer della zona.`;
            default:
                return 'Prova a togliere un filtro o ad allargare la zona.';
        }
    })();

    return (
        <>
            <Head title={seo.title} />

            <TrainerSearchBar
                // A new search (or "Cancella i filtri") starts the panel again.
                key={`${nome}-${city?.slug}-${disciplina.join()}-${obiettivo.join()}-${modalita.join()}`}
                value={{ disciplina, obiettivo, nome, city, modalita }}
                disciplines={disciplines}
                goals={goals}
                cities={cities}
                areas={areas}
                onSearch={search}
                filters={filtersButton('size-14')}
            />

            <div className="mx-auto flex w-full max-w-300 flex-1 flex-col gap-4 px-4 pt-5 pb-16 md:gap-6 md:px-8 md:pt-8">
                <ResultsHeader
                    title={heading}
                    sort={
                        <div className="flex items-center gap-2">
                            {filtersButton('h-11 px-4.5 max-md:hidden')}
                            <SortMenu
                                options={sortOptions}
                                value={ordina ?? 'pertinenza'}
                                onChange={(value) =>
                                    changeFilters({
                                        ordina:
                                            value === 'pertinenza'
                                                ? null
                                                : value,
                                    })
                                }
                            />
                        </div>
                    }
                />

                {trainers.length > 0 ? (
                    <>
                        <div className="flex flex-col gap-8 md:gap-11">
                            {resultRows(trainers, place).map(trainerRow)}
                        </div>
                        <SearchPagination
                            {...pagination}
                            mergeProp="trainers"
                            pageUrl={(pagina) =>
                                searchUrl({ ...filters, pagina }, city?.slug)
                            }
                        />
                    </>
                ) : (
                    <>
                        <EmptyResults
                            title="Nessun trainer con questi filtri"
                            hint={emptyHint}
                            onReset={resetFilters}
                        />
                        {suggestions && (
                            <SuggestionsSection
                                id="suggestions-title"
                                title="Profili simili"
                            >
                                {trainerRow({
                                    title: null,
                                    trainers: suggestions.trainers,
                                })}
                            </SuggestionsSection>
                        )}
                    </>
                )}
            </div>

            <FiltersSheet
                open={filtersOpen}
                onOpenChange={setFiltersOpen}
                filters={sheetFilters}
                showFavorites={isClient}
                onApply={(next) => visit({ ...filters, ...next })}
            />
        </>
    );
}
