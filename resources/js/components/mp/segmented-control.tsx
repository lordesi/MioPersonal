import { useRef } from 'react';
import type { KeyboardEvent } from 'react';
import { cn } from '@/lib/utils';

type Option<T extends string> = { value: T; label: string };

type SegmentedControlProps<T extends string> = {
    /** For screen readers: "Cosa cerchi". */
    label: string;
    options: readonly Option<T>[];
    value: T;
    onValueChange: (value: T) => void;
    /**
     * white: the chosen one is white with dark text (search).
     * brand: the chosen one has a turquoise outline and text (forms, e.g. "Sei" of Contatti).
     * fill: a grey track, the chosen one filled turquoise (the tabs of "Disponibilità").
     */
    tone?: 'white' | 'brand' | 'fill';
    className?: string;
};

/**
 * One choice among a few, side by side in a round track (design system
 * "SegmentedControl", white variant): the chosen one is white with dark
 * text, or (brand) outlined in turquoise. A radio group: the arrows move the choice, like the native radios.
 */
export default function SegmentedControl<T extends string>({
    label,
    options,
    value,
    onValueChange,
    tone = 'white',
    className,
}: SegmentedControlProps<T>) {
    const buttons = useRef<(HTMLButtonElement | null)[]>([]);

    const move = (event: KeyboardEvent, index: number) => {
        const step = {
            ArrowRight: 1,
            ArrowDown: 1,
            ArrowLeft: -1,
            ArrowUp: -1,
        }[event.key];

        if (step === undefined) {
            return;
        }

        event.preventDefault();
        const next = (index + step + options.length) % options.length;
        onValueChange(options[next].value);
        buttons.current[next]?.focus();
    };

    const chosen = options.findIndex((option) => option.value === value);
    // The track's padding: the fill sits inside it, one option wide.
    const inset = tone === 'brand' ? '0.125rem' : '0.25rem';

    return (
        <div
            role="radiogroup"
            aria-label={label}
            className={cn(
                'relative flex w-full gap-0.5 rounded-full',
                tone === 'white'
                    ? 'p-1 shadow-[inset_0_0_0_1px_var(--field)]'
                    : tone === 'fill'
                      ? 'bg-secondary p-1'
                      : 'p-0.5 shadow-[inset_0_0_0_1px_#26282c]',
                className,
            )}
        >
            {/* The chosen one's look, sliding from an option to the other. */}
            <span
                aria-hidden="true"
                className={cn(
                    'pointer-events-none absolute rounded-full transition-[translate,opacity] duration-340 ease-ios motion-reduce:transition-none',
                    tone === 'white'
                        ? 'bg-foreground shadow-[0_2px_6px_0_rgba(0,0,0,0.3)] in-[.trainer-area]:bg-transparent in-[.trainer-area]:shadow-[inset_0_0_0_1.5px_var(--brand)]'
                        : tone === 'fill'
                          ? 'bg-primary'
                          : 'shadow-[inset_0_0_0_1.5px_var(--brand)]',
                    chosen < 0 && 'opacity-0',
                )}
                style={{
                    top: inset,
                    bottom: inset,
                    left: inset,
                    width: `calc((100% - 2 * ${inset} - ${(options.length - 1) * 2}px) / ${options.length})`,
                    translate: `calc(${Math.max(chosen, 0)} * (100% + 2px)) 0`,
                }}
            />
            {options.map((option, index) => {
                const checked = option.value === value;

                return (
                    <button
                        key={option.value}
                        ref={(element) => {
                            buttons.current[index] = element;
                        }}
                        type="button"
                        role="radio"
                        aria-checked={checked}
                        tabIndex={checked ? 0 : -1}
                        onClick={() => onValueChange(option.value)}
                        onKeyDown={(event) => move(event, index)}
                        className={cn(
                            'relative min-w-0 flex-1 truncate rounded-full px-3 text-[15px] text-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
                            tone === 'white'
                                ? // The trainer area has no white buttons: turquoise outline there.
                                  'min-h-9 font-semibold aria-checked:text-background in-[.trainer-area]:aria-checked:text-brand'
                                : tone === 'fill'
                                  ? 'min-h-10 font-semibold aria-checked:text-primary-foreground'
                                  : 'min-h-10 font-normal aria-checked:font-semibold aria-checked:text-brand',
                        )}
                    >
                        {option.label}
                    </button>
                );
            })}
        </div>
    );
}
