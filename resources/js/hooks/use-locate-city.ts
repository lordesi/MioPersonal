import { useState } from 'react';
import { closestCity, currentPosition, PositionError } from '@/lib/geo';
import { nearestCity } from '@/lib/municipalities';

export const LOCATION_ERROR =
    'Non riusciamo a leggere la tua posizione: scegli la città dall’elenco.';
export const LOCATION_DENIED =
    'Hai bloccato la posizione: attivala dalle impostazioni del browser o scegli la città dall’elenco.';

type Point = { lat: number; lng: number };

/** The municipality found: value = slug, label = "Nome (SIGLA)". */
export type LocatedCity = { value: string; label: string };

/**
 * The municipality where the user is: asked to the server
 * (/api/municipalities/nearest, every municipality has its center). When the
 * server can't answer, the closest of `capitals`, found in the browser.
 */
export async function locateCity(
    capitals: readonly (Point & LocatedCity)[],
): Promise<LocatedCity | null> {
    const position = await currentPosition();

    try {
        const city = await nearestCity(position);

        if (city) {
            return city;
        }
    } catch (problem) {
        console.error(problem);
    }

    const capital = closestCity([...capitals], position);

    return capital ? { value: capital.value, label: capital.label } : null;
}

/** The message for a failed "Usa la mia posizione". */
export function locationErrorMessage(problem: unknown): string {
    return problem instanceof PositionError && problem.problem === 'denied'
        ? LOCATION_DENIED
        : LOCATION_ERROR;
}

/**
 * "Usa la mia posizione": asks the browser for the position and gives the
 * municipality where the user is (see locateCity).
 */
export function useLocateCity(
    capitals: readonly (Point & LocatedCity)[],
    onFound: (city: LocatedCity) => void,
) {
    const [locating, setLocating] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const locate = () => {
        setLocating(true);
        setError(null);

        locateCity(capitals)
            .then((city) => {
                if (city) {
                    onFound(city);
                } else {
                    setError(LOCATION_ERROR);
                }
            })
            .catch((problem: unknown) =>
                setError(locationErrorMessage(problem)),
            )
            .finally(() => setLocating(false));
    };

    return { locate, locating, error };
}
