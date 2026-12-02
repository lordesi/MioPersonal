import { formatPrice } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { TrainerClient } from '@/types';

/**
 * The top of the card of a client (design "Trainer · Scheda cliente · V5"):
 * the sessions done, the attendance and what they spent.
 */
export default function ClientSummary({ client }: { client: TrainerClient }) {
    const over = client.done + client.missed;
    const attendance = over > 0 ? Math.round((client.done / over) * 100) : null;

    const stats = [
        { label: 'Sedute fatte', value: String(client.done), brand: false },
        {
            label: 'Presenze',
            value: attendance === null ? '–' : `${attendance}%`,
            brand: attendance !== null,
        },
        {
            label: 'Spesi con te',
            value: formatPrice(client.paidCents),
            brand: false,
        },
    ];

    return (
        <dl className="grid grid-cols-3 gap-3">
            {stats.map((stat) => (
                <div key={stat.label} className="flex flex-col gap-0.5">
                    <dt className="order-2 text-[13px] text-muted-foreground">
                        {stat.label}
                    </dt>
                    <dd
                        className={cn(
                            'order-1 text-[26px] leading-8 font-bold tracking-[-0.02em] tabular-nums md:text-[30px] md:leading-9',
                            stat.brand && 'text-brand',
                        )}
                    >
                        {stat.value}
                    </dd>
                </div>
            ))}
        </dl>
    );
}
