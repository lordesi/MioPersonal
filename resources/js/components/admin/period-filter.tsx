import { router } from '@inertiajs/react';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { AdminPeriod } from '@/types';

type PeriodKey = AdminPeriod['key'];

const presets: { value: PeriodKey; label: string }[] = [
    { value: 'oggi', label: 'Oggi' },
    { value: '7g', label: '7 giorni' },
    { value: '30g', label: '30 giorni' },
    { value: '90g', label: '90 giorni' },
    { value: 'personalizzato', label: 'Personalizzato' },
];

const dateInput =
    'h-9 rounded-lg border border-input bg-card px-2.5 text-base text-foreground tabular-nums md:text-sm';

/**
 * "Oggi · 7 giorni · 30 giorni · 90 giorni · Personalizzato": reloads the
 * page with ?periodo=… (App\Support\Admin\Period), keeping the other filters
 * of the address. The custom one asks for the two days first.
 */
export default function PeriodFilter({
    period,
    url,
}: {
    period: AdminPeriod;
    /** The page to reload, without the query string. */
    url: string;
}) {
    const [custom, setCustom] = useState(period.key === 'personalizzato');
    const [from, setFrom] = useState(period.from);
    const [to, setTo] = useState(period.to);

    const visit = (query: Record<string, string>) => {
        const current = Object.fromEntries(
            new URLSearchParams(window.location.search),
        );
        delete current.dal;
        delete current.al;
        delete current.page;
        router.get(
            url,
            { ...current, ...query },
            { preserveScroll: true, preserveState: true },
        );
    };

    const choose = (key: PeriodKey) => {
        if (key === 'personalizzato') {
            setCustom(true);

            return;
        }

        setCustom(false);
        visit({ periodo: key });
    };

    const submit = (event: FormEvent) => {
        event.preventDefault();
        visit({ periodo: 'personalizzato', dal: from, al: to });
    };

    const current = custom ? 'personalizzato' : period.key;

    return (
        <div className="flex flex-wrap items-center gap-2">
            <div
                role="group"
                aria-label="Periodo"
                className="inline-flex h-9 items-center rounded-lg border bg-card p-0.5"
            >
                {presets.map((preset) => (
                    <button
                        key={preset.value}
                        type="button"
                        aria-pressed={current === preset.value}
                        title={
                            preset.value === 'personalizzato'
                                ? 'Scegli le date'
                                : undefined
                        }
                        onClick={() => choose(preset.value)}
                        className={cn(
                            'h-full rounded-md px-3 text-[13px] font-medium whitespace-nowrap tabular-nums transition-colors',
                            current === preset.value
                                ? 'bg-foreground text-background'
                                : 'text-muted-foreground hover:bg-secondary hover:text-foreground',
                        )}
                    >
                        {preset.label}
                    </button>
                ))}
            </div>
            {custom && (
                <form
                    onSubmit={submit}
                    className="flex flex-wrap items-center gap-2"
                >
                    <label className="flex items-center gap-1.5 text-[13px] text-muted-foreground">
                        Dal
                        <input
                            type="date"
                            required
                            value={from}
                            max={to}
                            onChange={(event) => setFrom(event.target.value)}
                            className={dateInput}
                        />
                    </label>
                    <label className="flex items-center gap-1.5 text-[13px] text-muted-foreground">
                        al
                        <input
                            type="date"
                            required
                            value={to}
                            min={from}
                            onChange={(event) => setTo(event.target.value)}
                            className={dateInput}
                        />
                    </label>
                    <Button type="submit" size="sm">
                        Applica
                    </Button>
                </form>
            )}
        </div>
    );
}
