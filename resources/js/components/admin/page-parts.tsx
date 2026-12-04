import type { ReactNode } from 'react';
import { useId } from 'react';
import { cn } from '@/lib/utils';

/**
 * The building blocks of the admin pages, so that every page reads the same
 * way: a toolbar (what you are looking at · the filters), then sections with
 * a title, one line of explanation and their content.
 */

/** "6 set – 4 dic · confronto con i 90 giorni prima" on the left, the filters on the right. */
export function PageToolbar({
    description,
    children,
}: {
    description?: ReactNode;
    children?: ReactNode;
}) {
    return (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
            <p className="text-[13px] text-muted-foreground tabular-nums">
                {description}
            </p>
            {children && (
                <div className="flex flex-wrap items-center gap-2">
                    {children}
                </div>
            )}
        </div>
    );
}

/** A part of a page: title, one line on what it says, an optional link on the right. */
export function Section({
    id,
    title,
    description,
    action,
    children,
    className,
}: {
    id?: string;
    title: string;
    description?: ReactNode;
    action?: ReactNode;
    children: ReactNode;
    className?: string;
}) {
    const titleId = useId();

    return (
        <section
            id={id}
            aria-labelledby={titleId}
            className={cn('flex scroll-mt-24 flex-col gap-3', className)}
        >
            <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
                <div className="flex flex-col gap-0.5">
                    <h2
                        id={titleId}
                        className="text-base font-semibold tracking-tight"
                    >
                        {title}
                    </h2>
                    {description && (
                        <p className="text-[13px] text-muted-foreground">
                            {description}
                        </p>
                    )}
                </div>
                {action && <div className="text-[13px]">{action}</div>}
            </div>
            {children}
        </section>
    );
}

/** The index of a long page: links to its sections, it stays on top while scrolling. */
export function SectionNav({
    items,
}: {
    items: { id: string; label: string }[];
}) {
    return (
        <nav
            aria-label="In questa pagina"
            className="sticky top-0 z-10 -mx-4 flex gap-1 overflow-x-auto border-b bg-secondary/95 px-4 py-2 backdrop-blur lg:-mx-8 lg:px-8"
        >
            {items.map((item) => (
                <a
                    key={item.id}
                    href={`#${item.id}`}
                    className="h-8 shrink-0 rounded-md px-3 text-[13px] leading-8 font-medium whitespace-nowrap text-muted-foreground hover:bg-background hover:text-foreground"
                >
                    {item.label}
                </a>
            ))}
        </nav>
    );
}

/** A row of buttons in one box, one of them pressed: the charts' tabs. */
export function Segmented<T extends string>({
    options,
    value,
    onChange,
    label,
}: {
    options: { value: T; label: string }[];
    value: T;
    onChange: (value: T) => void;
    label: string;
}) {
    return (
        <div
            role="group"
            aria-label={label}
            className="inline-flex max-w-full items-center overflow-x-auto rounded-lg border bg-card p-0.5"
        >
            {options.map((option) => (
                <button
                    key={option.value}
                    type="button"
                    aria-pressed={value === option.value}
                    onClick={() => onChange(option.value)}
                    className={cn(
                        'h-8 shrink-0 rounded-md px-3 text-[13px] font-medium whitespace-nowrap transition-colors',
                        value === option.value
                            ? 'bg-foreground text-background'
                            : 'text-muted-foreground hover:bg-secondary hover:text-foreground',
                    )}
                >
                    {option.label}
                </button>
            ))}
        </div>
    );
}

/** The filters of a list as tabs with their count, e.g. "Da verificare 7". */
export function FilterTabs<T extends string>({
    options,
    value,
    onChange,
    label,
}: {
    options: { value: T; label: string; count?: number }[];
    value: T;
    onChange: (value: T) => void;
    label: string;
}) {
    return (
        <div
            role="group"
            aria-label={label}
            className="-mb-px flex gap-5 overflow-x-auto"
        >
            {options.map((option) => {
                const active = option.value === value;

                return (
                    <button
                        key={option.value}
                        type="button"
                        aria-pressed={active}
                        onClick={() => onChange(option.value)}
                        className={cn(
                            'flex h-10 shrink-0 items-center gap-1.5 border-b-2 text-[13px] font-medium whitespace-nowrap transition-colors',
                            active
                                ? 'border-foreground text-foreground'
                                : 'border-transparent text-muted-foreground hover:text-foreground',
                        )}
                    >
                        {option.label}
                        {option.count !== undefined && (
                            <span
                                className={cn(
                                    'rounded-full px-1.5 text-[11px] font-semibold tabular-nums',
                                    active
                                        ? 'bg-foreground text-background'
                                        : 'bg-secondary text-muted-foreground',
                                )}
                            >
                                {option.count}
                            </span>
                        )}
                    </button>
                );
            })}
        </div>
    );
}

/** Three small numbers side by side inside a panel, e.g. "Ricerche · Senza risultati". */
export function StatRow({
    items,
}: {
    items: { label: string; value: string; hint?: string }[];
}) {
    return (
        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-border sm:grid-cols-[repeat(auto-fit,minmax(10rem,1fr))]">
            {items.map((item) => (
                <div
                    key={item.label}
                    className="flex flex-col gap-0.5 bg-card px-3.5 py-3"
                >
                    <dt className="text-xs text-muted-foreground">
                        {item.label}
                    </dt>
                    <dd className="text-xl font-semibold tracking-tight tabular-nums">
                        {item.value}
                    </dd>
                    {item.hint && (
                        <dd className="text-xs text-muted-foreground">
                            {item.hint}
                        </dd>
                    )}
                </div>
            ))}
        </dl>
    );
}

/**
 * The tables of the admin pages: a grey header band, numbers aligned on the
 * right, a light hover on the rows.
 */
export const table = {
    wrap: 'relative overflow-x-auto rounded-xl border bg-card',
    table: 'w-full text-left text-sm',
    head: 'border-b bg-secondary/60 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase',
    th: 'px-3 py-2.5 font-semibold whitespace-nowrap first:pl-4 last:pr-4',
    thNum: 'px-3 py-2.5 text-right font-semibold whitespace-nowrap first:pl-4 last:pr-4',
    row: 'border-t first:border-t-0 hover:bg-secondary/40',
    td: 'px-3 py-3 align-middle first:pl-4 last:pr-4',
    tdNum: 'px-3 py-3 text-right align-middle tabular-nums first:pl-4 last:pr-4',
    empty: 'p-8 text-center text-sm text-muted-foreground',
} as const;
