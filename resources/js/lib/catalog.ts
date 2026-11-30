import type { CatalogOption } from '@/types';

/** The options of one category, for the grouped menus. */
export type CatalogGroup<T extends CatalogOption> = {
    category: string;
    options: T[];
};

/**
 * The disciplines category by category ("Forza", "Combattimento"…), in the
 * order they come from the server (App\Support\CatalogOptions::disciplines).
 * An option without a category goes in "Altro".
 */
export function groupByCategory<T extends CatalogOption>(
    options: readonly T[],
): CatalogGroup<T>[] {
    const groups: CatalogGroup<T>[] = [];

    for (const option of options) {
        const category = option.category ?? 'Altro';
        const group = groups.find((item) => item.category === category);

        if (group) {
            group.options.push(option);
        } else {
            groups.push({ category, options: [option] });
        }
    }

    return groups;
}
