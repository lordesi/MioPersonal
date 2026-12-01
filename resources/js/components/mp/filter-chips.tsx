import type { ReactNode } from 'react';
import { ModalSheetFooter } from '@/components/mp/modal-sheet';
import { cn } from '@/lib/utils';

/**
 * A choice of the filters, as the ranges of "Disponibilità": grey fill,
 * turquoise fill when chosen. Grey of `secondary`, so it shows on the
 * cards (`bg-card`) and on the black page alike.
 */
export function optionChipClassName(on: boolean): string {
    return cn(
        'inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl px-3.5 text-[15px] font-semibold whitespace-nowrap transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
        on
            ? 'bg-primary text-primary-foreground'
            : 'bg-secondary text-foreground hover:bg-[#2a2c30]',
    );
}

/** The title of a group of choices: "Quando", "Prezzo a seduta"… */
export const filterTitleClassName = 'mb-3 text-[17px] leading-5.5 font-bold';

/** A group of chips in a "Filtri" window: "Disciplina", "Servizi"… */
export function FilterGroup({
    title,
    scroll = false,
    children,
}: {
    title: string;
    /** On phones one row that scrolls sideways, as in the design. */
    scroll?: boolean;
    children: ReactNode;
}) {
    return (
        <fieldset className="min-w-0">
            <legend className={filterTitleClassName}>{title}</legend>
            <div
                className={cn(
                    'flex flex-wrap gap-2',
                    scroll &&
                        'max-md:-mx-6 max-md:[scrollbar-width:none] max-md:flex-nowrap max-md:overflow-x-auto max-md:px-6 max-md:[&::-webkit-scrollbar]:hidden',
                )}
            >
                {children}
            </div>
        </fieldset>
    );
}

/** One chip: turquoise fill when on. */
export function Chip({
    pressed,
    onClick,
    children,
}: {
    pressed: boolean;
    onClick: () => void;
    children: ReactNode;
}) {
    return (
        <button
            type="button"
            aria-pressed={pressed}
            onClick={onClick}
            className={optionChipClassName(pressed)}
        >
            {children}
        </button>
    );
}

/**
 * The bottom of a "Filtri" window: "Azzera" (desktop only, as in the
 * design: on phones "Tutte" does it) and "Applica", filled turquoise as the
 * final action of the trainer pages. No line above it.
 */
export function FilterFooter({ onReset }: { onReset: () => void }) {
    return (
        <ModalSheetFooter className="md:border-t-0">
            <button
                type="button"
                onClick={onReset}
                className="hidden h-12.5 items-center rounded-full bg-secondary px-5 text-[15px] font-semibold text-foreground outline-none hover:bg-[#2a2c30] focus-visible:ring-[3px] focus-visible:ring-ring/50 md:inline-flex"
            >
                Azzera
            </button>
            <button
                type="submit"
                className="inline-flex h-12.5 flex-1 items-center justify-center rounded-full bg-brand text-[17px] font-semibold text-[#0a0a0a] shadow-[0_8px_24px_0_rgba(66,215,217,0.28)] transition-colors outline-none hover:bg-[#7fe6e7] focus-visible:ring-[3px] focus-visible:ring-ring/50 md:max-w-55"
            >
                Applica
            </button>
        </ModalSheetFooter>
    );
}

/** A list filter: adds or removes one value. */
export function toggleIn<T extends string>(list: T[], value: T): T[] {
    return list.includes(value)
        ? list.filter((item) => item !== value)
        : [...list, value];
}
