import { router } from '@inertiajs/react';
import { useEffect, useState } from 'react';
import { useSlidingFill } from '@/lib/motion';
import { cn } from '@/lib/utils';

/**
 * The pill of tabs of the trainer area ("Giorno · Settimana · Mese" in the
 * calendar, "Sedute · Dati · Note" in the client card): on #121315, the
 * chosen one in turquoise. The turquoise slides to the tab tapped at once,
 * even when its content comes from the server (the views of the calendar).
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
    // The tab tapped, until `value` follows (or the visit stops).
    const [pending, setPending] = useState<T | null>(null);
    const [seenValue, setSeenValue] = useState(value);

    if (seenValue !== value) {
        setSeenValue(value);
        setPending(null);
    }

    const shown = pending ?? value;

    useEffect(
        () =>
            router.on('finish', (event) => {
                if (!event.detail.visit.completed) {
                    setPending(null);
                }
            }),
        [],
    );

    const slider = useSlidingFill(
        options.findIndex((item) => item.value === shown),
    );

    return (
        <div
            ref={slider.container}
            role="tablist"
            aria-label={label}
            className={cn(
                'relative flex rounded-full bg-[#121315] p-1',
                className,
            )}
        >
            <span
                ref={slider.fill}
                aria-hidden="true"
                className="mp-slide-fill rounded-full bg-[#42D7D9]"
            />
            {options.map((item) => {
                const on = item.value === shown;

                return (
                    <button
                        key={item.value}
                        type="button"
                        role="tab"
                        aria-selected={item.value === value}
                        aria-controls={controls?.(item.value)}
                        data-slide-item
                        onClick={() => {
                            setPending(item.value);
                            onChange(item.value);
                        }}
                        className={cn(
                            'relative h-10 flex-1 cursor-pointer rounded-full border-0 px-3.5 text-[15px] font-semibold outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#42D7D9]',
                            on
                                ? 'text-black'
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
