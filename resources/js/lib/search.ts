import { search } from '@/routes/trainers';

/**
 * Filters of the search page. The names are in Italian because they appear
 * in the address bar, e.g. /personal-trainer/roma?disciplina=pilates.
 * The server checks them in TrainerSearchController.
 */
export type SearchFilters = {
    /** Words of the trainer's name, in any order. */
    nome?: string | null;
    /** One or more slugs: the trainer must do all of them. */
    disciplina?: string[] | null;
    /** One or more goal slugs: the trainer must work on all of them. */
    obiettivo?: string[] | null;
    /** Where the trainer works: any of the ones chosen. */
    modalita?: SearchMode[] | null;
    disponibilita?: 'oggi' | '3-giorni' | 'settimana' | null;
    /** "Scegli data": one day, YYYY-MM-DD (from today to 60 days later). */
    data?: string | null;
    /** "Fascia oraria": the slot starts in this part of the day. */
    fascia?: 'mattina' | 'pomeriggio' | 'sera' | null;
    prezzo?: 'fino-35' | '35-50' | '50-75' | '75-100' | 'oltre-100' | null;
    valutazione?: '3' | '4' | '4-5' | null;
    /** Only the client's saved trainers. */
    preferiti?: '1' | null;
    ordina?: 'slot' | 'prezzo' | 'valutazione' | null;
    pagina?: number | null;
};

/** The filters with more values: [] = not set. */
type ListFilter = 'disciplina' | 'obiettivo' | 'modalita';

/** Every filter of the page, as the server sends it: null (or [] for the lists) = not set. */
export type ActiveFilters = {
    [Key in Exclude<keyof SearchFilters, 'pagina' | ListFilter>]-?: NonNullable<
        SearchFilters[Key]
    > | null;
} & {
    [Key in ListFilter]-?: NonNullable<SearchFilters[Key]>;
};

/** "Modalità": the places of TrainerSearchController::MODES. */
export type SearchMode = 'palestra' | 'aperto' | 'online' | 'domicilio';

export const searchModes: { value: SearchMode; label: string }[] = [
    { value: 'palestra', label: 'In palestra o studio' },
    { value: 'aperto', label: 'All’aperto' },
    { value: 'online', label: 'Online' },
    { value: 'domicilio', label: 'A domicilio' },
];

/** "Tutte le modalità", "Online", "Online +1". */
export function modesLabel(modes: SearchMode[]): string {
    const first = searchModes.find((mode) => modes.includes(mode.value));

    if (first === undefined) {
        return 'Tutte le modalità';
    }

    return modes.length > 1
        ? `${first.label} +${modes.length - 1}`
        : first.label;
}

/** A discipline or a city of the menus. */
/** A choice of the search; disciplines also have their group ("Combattimento"…). */
export type SearchOption = { value: string; label: string; category?: string };

/**
 * URL of the search page, keeping only the filters that are set.
 * The place goes in the path: a municipality (/personal-trainer/roma), a
 * province (/personal-trainer/provincia/milano) or a region
 * (/personal-trainer/regione/lombardia); without it, all of Italy.
 * Lists go in one value separated by commas: ?disciplina=crossfit,calisthenics.
 */
export function searchUrl(
    filters: SearchFilters = {},
    city?: string | null,
): string {
    const query = Object.fromEntries(
        Object.entries(filters)
            .map(([name, value]) => [
                name,
                Array.isArray(value) ? value.join(',') : value,
            ])
            .filter(([, value]) => Boolean(value)),
    );

    // Wayfinder would write the "/" of "provincia/milano" as %2F.
    const italy = search.url(undefined, { query });
    const url = city
        ? italy.replace('/personal-trainer', `/personal-trainer/${city}`)
        : italy;

    // The browser would write the commas as %2C: the plain ones read better.
    return url.replaceAll('%2C', ',');
}
