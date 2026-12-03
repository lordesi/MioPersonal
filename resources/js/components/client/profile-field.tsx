import { useId } from 'react';
import type { ReactNode } from 'react';

/**
 * Chip of "Il tuo obiettivo", "Discipline" and "Su di te", as the chips of
 * the trainer ("Disponibilità"): grey, turquoise when chosen.
 */
export const pillClassName =
    'h-10 min-w-0 gap-1.5 rounded-xl border-0 bg-card px-3.5 text-[15px] font-semibold text-muted-foreground shadow-none first:rounded-xl last:rounded-xl hover:bg-card hover:text-foreground data-[state=on]:bg-primary data-[state=on]:text-primary-foreground data-[state=on]:hover:bg-primary/90 data-[state=on]:hover:text-primary-foreground';

/** A question of "Completa il tuo profilo": its label, a hint on the right and the answers. */
export function Field({
    label,
    hint,
    children,
}: {
    label: string;
    hint?: string;
    children: (labelId: string) => ReactNode;
}) {
    const labelId = useId();

    return (
        <div className="flex flex-col gap-2.5">
            <div className="flex items-baseline justify-between gap-2">
                <span id={labelId} className="text-sm font-semibold">
                    {label}
                </span>
                {hint && (
                    <span className="text-[13px] text-muted-foreground tabular-nums">
                        {hint}
                    </span>
                )}
            </div>
            {children(labelId)}
        </div>
    );
}
