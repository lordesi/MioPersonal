import { cn } from '@/lib/utils';

/**
 * The pill of tabs of the trainer area ("Giorno · Settimana · Mese" in the
 * calendar, "Sedute · Dati · Note" in the client card): on #121315, the
 * chosen one in turquoise.
 */
export default function PillTabs<T extends string>({
    options,
    value,
    onChange,
    label,
    controls,
    className,
}: {
    options: readonly { value: T; label: string }[];
    value: T;
    onChange: (value: T) => void;
    /** For screen readers, e.g. "Vista del calendario". */
    label: string;
    /** The id of the panel each tab shows, when there is one. */
    controls?: (value: T) => string;
    className?: string;
}) {
    return (
        <div
            role="tablist"
            aria-label={label}
            className={cn('flex rounded-full bg-[#121315] p-1', className)}
        >
            {options.map((item) => {
                const on = item.value === value;

                return (
                    <button
                        key={item.value}
                        type="button"
                        role="tab"
                        aria-selected={on}
                        aria-controls={controls?.(item.value)}
                        onClick={() => onChange(item.value)}
                        className={cn(
                            'h-10 flex-1 cursor-pointer rounded-full border-0 px-3.5 text-[15px] font-semibold outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#42D7D9]',
                            on
                                ? 'bg-[#42D7D9] text-black'
                                : 'bg-transparent text-foreground',
                        )}
                    >
                        {item.label}
                    </button>
                );
            })}
        </div>
    );
}
