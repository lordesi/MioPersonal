import { ArrowRight, CalendarCheck } from 'lucide-react';
import { carbCardClassName } from '@/components/mp/area-bits';
import { romeParts } from '@/lib/calendar';
import { formatDayLong, formatDayRelative, formatTime } from '@/lib/format';
import { cn } from '@/lib/utils';

/**
 * The chosen day has nothing while a session waits on another day: one
 * compact row ("Giornata libera"), the next one shows big right below.
 */
export function FreeDay({ day, today }: { day: string; today: string }) {
    return (
        <div
            className={cn(
                carbCardClassName,
                'flex items-center gap-3.5 px-4 py-3.5',
            )}
        >
            <span
                aria-hidden="true"
                className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand/12 text-brand"
            >
                <CalendarCheck className="size-5" />
            </span>
            <div className="min-w-0">
                <p className="text-[16px] leading-5.5 font-semibold">
                    {day === today ? 'Oggi sei libero' : 'Giornata libera'}
                </p>
                <p className="text-[14px] leading-5 text-muted-foreground">
                    Niente in agenda{' '}
                    {day === today
                        ? 'per oggi'
                        : `per ${formatDayLong(day).toLowerCase()}`}
                    .
                </p>
            </div>
        </div>
    );
}

/**
 * "Prossima seduta · Gio 3 dic, 10:00" over the big card of the next one
 * when it is on another day; the date brings to its day.
 */
export function NextLabel({
    label,
    start,
    onPick,
}: {
    label: string;
    start: string;
    onPick: (date: string) => void;
}) {
    return (
        <button
            type="button"
            onClick={() => onPick(romeParts(start).date)}
            className="mt-1 flex items-center gap-2 self-start rounded-md text-[15px] font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
            <span className="size-2 rounded-full bg-brand" aria-hidden="true" />
            <span className="text-muted-foreground">{label}</span>
            <span className="text-brand">
                {formatDayRelative(start)}, {formatTime(start)}
            </span>
            <ArrowRight aria-hidden="true" className="size-4 text-brand" />
        </button>
    );
}
