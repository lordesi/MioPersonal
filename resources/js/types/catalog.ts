/** An item of the catalog lists (App\Support\CatalogOptions): value = slug, label = name. */
export type CatalogOption = {
    value: string;
    label: string;
    /** Disciplines only: the group of the menus ("Forza", "Combattimento"…). */
    category?: string;
};

/**
 * A municipality: label = "Nome (SIGLA)", since some share a name. The pages
 * get only the chosen ones; the fields ask /api/municipalities while typing.
 */
export type CityOption = CatalogOption & {
    region?: string;
};

/**
 * A provincial capital with its center, to find the closest one to the
 * user's position (only the capitals have coordinates).
 */
export type CityWithCoordinates = CityOption & {
    region: string;
    lat: number;
    lng: number;
};
