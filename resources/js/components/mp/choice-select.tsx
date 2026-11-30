import { ChevronDown } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import {
    choiceMenuContentClassName,
    choiceMenuItemClassName,
    choiceMenuTriggerClassName,
} from '@/components/mp/choice-menu';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuRadioGroup,
    DropdownMenuRadioItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { isIos } from '@/lib/pwa';
import { cn } from '@/lib/utils';

export type ChoiceOption<T extends string = string> = {
    value: T;
    label: string;
    /** A number on the right ("Saltate 3"); after the label on iOS. */
    count?: number;
};

type ChoiceSelectProps<T extends string> = {
    value: T;
    options: ChoiceOption<T>[];
    onChange: (value: T) => void;
    'aria-label': string;
    /** The error of the field, when there is one. */
    'aria-describedby'?: string;
    /** The pill: by default the dark one of "Statistiche". */
    className?: string;
    /** What the pill shows: by default the chosen label and the arrow. */
    children?: ReactNode;
    align?: 'start' | 'center' | 'end';
    disabled?: boolean;
    id?: string;
};

/**
 * A menu with one choice; `onChange` comes after the menu has closed, also
 * for the row already chosen (the dark menu). On iPhone and iPad the wheel of iOS (a native
 * <select> over the pill); elsewhere the dark list of "Statistiche", the
 * chosen row in turquoise (choice-menu.ts). The server and the first render
 * draw the dark menu: iOS is only known in the browser.
 */
export default function ChoiceSelect<T extends string>({
    value,
    options,
    onChange,
    'aria-label': ariaLabel,
    'aria-describedby': describedBy,
    className,
    children,
    align = 'end',
    disabled = false,
    id,
}: ChoiceSelectProps<T>) {
    const [ios, setIos] = useState(false);

    useEffect(() => {
        setIos(isIos());
    }, []);

    const label = options.find((option) => option.value === value)?.label;
    const content = children ?? (
        <>
            <span className="truncate">{label}</span>
            <ChevronDown aria-hidden="true" className="size-4.5 shrink-0" />
        </>
    );
    const pill = cn(choiceMenuTriggerClassName, className);

    if (ios) {
        return (
            <span
                className={cn(
                    pill,
                    'relative',
                    disabled && 'pointer-events-none opacity-50',
                )}
            >
                {content}
                {/* 16px: iOS does not zoom on it. */}
                <select
                    id={id}
                    aria-label={ariaLabel}
                    aria-describedby={describedBy}
                    value={value}
                    disabled={disabled}
                    onChange={(event) => onChange(event.target.value as T)}
                    className="absolute inset-0 size-full cursor-pointer appearance-none [font-size:16px] opacity-0"
                >
                    {options.map((option) => (
                        <option key={option.value} value={option.value}>
                            {option.count === undefined
                                ? option.label
                                : `${option.label} (${option.count})`}
                        </option>
                    ))}
                </select>
            </span>
        );
    }

    return (
        <DropdownMenu>
            <DropdownMenuTrigger
                id={id}
                aria-label={ariaLabel}
                aria-describedby={describedBy}
                disabled={disabled}
                className={cn(pill, 'disabled:opacity-50')}
            >
                {content}
            </DropdownMenuTrigger>
            <DropdownMenuContent
                align={align}
                // In a portal, out of the dark page: theme-dark for its colours,
                // without its black background (it wins over the utilities).
                className={cn(
                    'theme-dark',
                    choiceMenuContentClassName,
                    'max-h-(--radix-dropdown-menu-content-available-height) overflow-y-auto bg-[#1c1e21]!',
                )}
            >
                <DropdownMenuRadioGroup value={value}>
                    {options.map((option) => (
                        <DropdownMenuRadioItem
                            key={option.value}
                            value={option.value}
                            // After the menu has closed: a dialog opened while it closes loses its focus.
                            onSelect={() =>
                                window.setTimeout(
                                    () => onChange(option.value),
                                    0,
                                )
                            }
                            className={cn(
                                choiceMenuItemClassName,
                                option.count !== undefined &&
                                    'justify-between pr-3',
                            )}
                        >
                            {option.label}
                            {option.count !== undefined && (
                                <span className="tabular-nums opacity-60">
                                    {option.count}
                                </span>
                            )}
                        </DropdownMenuRadioItem>
                    ))}
                </DropdownMenuRadioGroup>
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
