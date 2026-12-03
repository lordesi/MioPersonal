import { useEffect, useState } from 'react';
import { municipalities, nearestMunicipality } from '@/routes/api';

/**
 * A municipality of /api/municipalities (App\Support\MunicipalitySearch).
 * value = slug, label = "Nome (SIGLA)": some municipalities share a name
 * (Castro BG and Castro LE), so the province always goes with it.
 */
export type CityChoice = { value: string; label: string; name: string };

type ApiMunicipality = {
    istat_code: string | null;
    slug: string;
    name: string;
    province_code: string;
    label: string;
};

/** Fewer letters find too much: the server answers nothing. */
export const MIN_SEARCH_LENGTH = 2;

/** The pause after the last key before asking the server. */
const DEBOUNCE_MS = 200;

/** The names already seen, by slug: the pages get only the chosen cities. */
const labels = new Map<string, string>();

/** Remembers the names of these cities (from the page or the server). */
export function rememberCities(
    options: readonly { value: string; label: string }[],
): void {
    for (const option of options) {
        labels.set(option.value, option.label);
    }
}

/** "Bergamo (BG)", or undefined while unknown. */
export function cityLabel(slug: string): string | undefined {
    return labels.get(slug);
}

const toChoice = (city: ApiMunicipality): CityChoice => ({
    value: city.slug,
    label: city.label,
    name: city.name,
});

async function ask(
    query: Record<string, string | number>,
    signal?: AbortSignal,
): Promise<CityChoice[]> {
    const response = await fetch(municipalities.url({ query }), {
        headers: { Accept: 'application/json' },
        signal,
    });

    if (!response.ok) {
        throw new Error(`municipalities ${response.status}`);
    }

    const body = (await response.json()) as { data: ApiMunicipality[] };
    const choices = body.data.map(toChoice);
    rememberCities(choices);

    return choices;
}

/**
 * The municipality closest to the point (/api/municipalities/nearest), or
 * null (at sea, abroad). The position goes rounded to about 1 km: enough to
 * find the municipality, and the server doesn't keep it.
 */
export async function nearestCity(point: {
    lat: number;
    lng: number;
}): Promise<CityChoice | null> {
    const round = (degrees: number) => Math.round(degrees * 100) / 100;
    const response = await fetch(
        nearestMunicipality.url({
            query: { lat: round(point.lat), lng: round(point.lng) },
        }),
        { headers: { Accept: 'application/json' } },
    );

    if (!response.ok) {
        throw new Error(`nearest municipality ${response.status}`);
    }

    const body = (await response.json()) as { data: ApiMunicipality | null };

    if (body.data === null) {
        return null;
    }

    const choice = toChoice(body.data);
    rememberCities([choice]);

    return choice;
}

/**
 * The municipalities whose name (or a word of it) starts with the text,
 * the most relevant first. Asked after a short pause, the older answers
 * are dropped.
 */
export function useMunicipalitySearch(text: string, limit = 8) {
    const query = text.trim();
    const enabled = query.length >= MIN_SEARCH_LENGTH;
    const [result, setResult] = useState<{
        query: string;
        options: CityChoice[];
    }>({ query: '', options: [] });
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        if (!enabled) {
            return;
        }

        const controller = new AbortController();
        const timer = window.setTimeout(() => {
            ask({ q: query, limit }, controller.signal)
                .then((options) => {
                    setResult({ query, options });
                    setFailed(false);
                })
                .catch((problem: unknown) => {
                    if (!controller.signal.aborted) {
                        console.error(problem);
                        setFailed(true);
                    }
                });
        }, DEBOUNCE_MS);

        return () => {
            window.clearTimeout(timer);
            controller.abort();
        };
    }, [query, limit, enabled]);

    const current = enabled && result.query === query;

    return {
        options: enabled ? result.options : [],
        /** The answer for the text written is not here yet. */
        loading: enabled && !current && !failed,
        /** The answer is for the text written (maybe empty). */
        searched: current,
        failed,
    };
}

/**
 * The names of these cities ("Nome (SIGLA)"): the known ones at once, the
 * others asked to the server (e.g. a draft saved in the browser).
 */
export function useCityLabels(slugs: readonly string[]) {
    const missing = slugs.filter((slug) => slug !== '' && !labels.has(slug));
    const key = missing.join(',');
    const [, setLoaded] = useState(0);

    useEffect(() => {
        if (key === '') {
            return;
        }

        const controller = new AbortController();
        ask({ slugs: key }, controller.signal)
            .then(() => setLoaded((count) => count + 1))
            .catch((problem: unknown) => {
                if (!controller.signal.aborted) {
                    console.error(problem);
                }
            });

        return () => controller.abort();
    }, [key]);

    return (slug: string) => labels.get(slug) ?? '';
}
