import { router } from '@inertiajs/react';
import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import TrainerPackageController from '@/actions/App/Http/Controllers/TrainerPackageController';
import PackageProgress from '@/components/trainer/package-progress';
import {
    greyRowClassName,
    smallButtonClassName,
} from '@/components/trainer/ui/styles';
import { cn } from '@/lib/utils';
import type { TrainerClient } from '@/types';

type ClientPackageProps = {
    pack: NonNullable<TrainerClient['package']>;
};

/**
 * The package in use in the card of a client: name, sessions done and
 * "Elimina". One package at a time: to add a new one before this ends, the
 * trainer deletes it; the sessions booked with it are called off.
 */
export default function ClientPackage({ pack }: ClientPackageProps) {
    const [confirming, setConfirming] = useState(false);
    const [deleting, setDeleting] = useState(false);

    return (
        <div
            className={cn(
                greyRowClassName,
                'flex flex-col gap-2.5 px-4 py-3.5',
            )}
        >
            <div className="flex items-baseline justify-between gap-3">
                <span className="flex min-w-0 flex-col">
                    <span className="text-[13px] text-muted-foreground">
                        Pacchetto
                    </span>
                    <span className="truncate text-[17px] font-semibold">
                        {pack.name}
                    </span>
                </span>
                <span className="shrink-0 text-[15px] font-bold tabular-nums">
                    {pack.done} di {pack.total} svolte
                </span>
            </div>
            <PackageProgress done={pack.done} total={pack.total} tone="dark" />

            {confirming ? (
                <div
                    role="alertdialog"
                    aria-label="Eliminare il pacchetto?"
                    className="flex flex-col gap-3 pt-1"
                >
                    <span className="text-[15px] font-semibold">
                        Eliminare il pacchetto? Le sedute già prenotate con
                        questo pacchetto vengono annullate e il cliente viene
                        avvisato. Quelle svolte restano nello storico.
                    </span>
                    <span className="flex flex-wrap gap-2">
                        <button
                            type="button"
                            onClick={() => setConfirming(false)}
                            disabled={deleting}
                            className={cn(smallButtonClassName, 'bg-[#1c1e21]')}
                        >
                            Indietro
                        </button>
                        <button
                            type="button"
                            disabled={deleting}
                            onClick={() =>
                                router.delete(
                                    TrainerPackageController.destroy.url(
                                        pack.id,
                                    ),
                                    {
                                        preserveScroll: true,
                                        onStart: () => setDeleting(true),
                                        onFinish: () => setDeleting(false),
                                    },
                                )
                            }
                            className={cn(
                                smallButtonClassName,
                                'bg-[#1c1e21] text-destructive',
                            )}
                        >
                            Elimina
                        </button>
                    </span>
                </div>
            ) : (
                <button
                    type="button"
                    onClick={() => setConfirming(true)}
                    className="inline-flex min-h-11 items-center gap-1.5 self-start text-[15px] font-medium text-muted-foreground outline-none hover:text-destructive focus-visible:ring-2 focus-visible:ring-ring"
                >
                    <Trash2 aria-hidden="true" className="size-4" />
                    Elimina pacchetto
                </button>
            )}
        </div>
    );
}
