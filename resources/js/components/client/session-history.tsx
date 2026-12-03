import { Link, router } from '@inertiajs/react';
import { History, RotateCcw, Star } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import ReviewForm from '@/components/client/review-form';
import {
    brandFilledButtonClassName,
    linkButtonClassName,
} from '@/components/trainer/ui/styles';
import { dateBlockParts, formatDayShort, formatTimeSpan } from '@/lib/format';
import { cn } from '@/lib/utils';
import { review as reviewRoute } from '@/routes/client/bookings';
import type { ClientPastSession } from '@/types';

/** Sessions shown before "Vedi tutte". */
const VISIBLE = 3;

/** "Lascia una recensione": the small pill, darker than the grey row. */
const smallPillClassName =
    'inline-flex h-9.5 items-center justify-center gap-1.5 rounded-full bg-card px-3.5 text-[13px] font-semibold text-foreground outline-none hover:bg-[#191a1d] focus-visible:ring-2 focus-visible:ring-ring';

/**
 * "Sedute svolte" in the window "Sedute passate", drawn like the lists of the
 * trainer ("Svolte" in the card of a client): grey rows with some space
 * between them, no lines. Each with "Lascia una recensione" (or the review
 * already left) and "Prenota di nuovo". Only the last three at first: "Vedi
 * tutte" opens the others. Empty, it says the history starts here.
 */
export default function SessionHistory({
    sessions,
}: {
    sessions: ClientPastSession[];
}) {
    const [showAll, setShowAll] = useState(false);

    if (sessions.length === 0) {
        return (
            <section
                aria-labelledby="storico-vuoto"
                className="flex flex-wrap items-center gap-4 rounded-2xl bg-secondary p-4"
            >
                <span className="flex size-12 flex-none items-center justify-center rounded-full bg-brand/12 text-brand">
                    <History aria-hidden="true" className="size-5.5" />
                </span>
                <span className="flex min-w-55 flex-1 flex-col gap-0.5">
                    <h2 id="storico-vuoto" className="text-base font-semibold">
                        Nessuna seduta svolta
                    </h2>
                    <span className="text-sm text-muted-foreground">
                        Dopo la prima seduta potrai recensire il trainer.
                    </span>
                </span>
            </section>
        );
    }

    const shown = showAll ? sessions : sessions.slice(0, VISIBLE);

    return (
        <section
            aria-labelledby="sedute-svolte"
            className="flex flex-col gap-3"
        >
            {/* The window "Sedute passate" shows the title. */}
            <h2 id="sedute-svolte" className="sr-only">
                Sedute svolte
            </h2>

            <ul className="flex flex-col gap-2">
                {shown.map((session) => (
                    <PastSessionItem key={session.id} session={session} />
                ))}
            </ul>

            {sessions.length > VISIBLE && (
                <button
                    type="button"
                    className={linkButtonClassName}
                    aria-expanded={showAll}
                    onClick={() => setShowAll(!showAll)}
                >
                    {showAll
                        ? 'Mostra meno'
                        : `Mostra tutte (${sessions.length})`}
                </button>
            )}
        </section>
    );
}

function PastSessionItem({ session }: { session: ClientPastSession }) {
    const [writing, setWriting] = useState(false);
    const [processing, setProcessing] = useState(false);
    const [error, setError] = useState<string>();
    const date = dateBlockParts(session.start);

    const publish = (review: { rating: number; text: string }) =>
        router.post(reviewRoute.url(session.id), review, {
            preserveScroll: true,
            onStart: () => setProcessing(true),
            onFinish: () => setProcessing(false),
            onSuccess: () => {
                setWriting(false);
                setError(undefined);
                toast.success('Recensione pubblicata. Grazie!');
            },
            onError: (errors) =>
                setError(
                    errors.review ??
                        errors.text ??
                        errors.rating ??
                        'Riprova tra poco.',
                ),
        });

    return (
        <li className="flex flex-col gap-3 rounded-2xl bg-secondary p-3.5 md:p-4">
            <div className="flex flex-wrap items-center gap-x-3.5 gap-y-3">
                <span className="flex h-13 w-12 flex-none flex-col items-center justify-center rounded-[14px] bg-card text-foreground tabular-nums">
                    <span className="text-[10px] leading-3 font-bold tracking-[0.08em] text-muted-foreground uppercase">
                        {date.weekday}
                    </span>
                    <span className="text-xl leading-6 font-bold">
                        {date.day}
                    </span>
                </span>
                <span className="flex min-w-0 flex-[1_1_220px] flex-col gap-0.75">
                    <span className="text-[15px] leading-5.5 font-semibold">
                        {session.discipline} con{' '}
                        <Link
                            href={session.trainerHref}
                            className="hover:underline"
                        >
                            {session.trainerName}
                        </Link>
                    </span>
                    <span className="text-[13px] leading-4.5 text-muted-foreground tabular-nums">
                        {formatDayShort(session.start)} ·{' '}
                        {formatTimeSpan(session.start, session.hours)} ·{' '}
                        {session.serviceName}
                    </span>
                </span>
                <span className="flex w-full flex-wrap items-center gap-2 md:ml-auto md:w-auto md:justify-end">
                    {session.canReview && !writing && (
                        <button
                            type="button"
                            className={smallPillClassName}
                            onClick={() => setWriting(true)}
                        >
                            <Star aria-hidden="true" className="size-3.5" />
                            Lascia una recensione
                        </button>
                    )}
                    {session.review && (
                        <span className="inline-flex h-9.5 items-center gap-1.5 rounded-full bg-card px-3.5 text-[13px] font-semibold text-muted-foreground tabular-nums">
                            <Star
                                aria-hidden="true"
                                className="size-3 fill-current text-brand"
                            />
                            Recensione lasciata · {session.review.rating}★
                        </span>
                    )}
                    <Link
                        href={session.trainerHref}
                        className={cn(
                            brandFilledButtonClassName,
                            'h-9.5 px-3.5 text-[13px] shadow-none',
                        )}
                    >
                        <RotateCcw
                            aria-hidden="true"
                            className="size-3.5"
                            strokeWidth={2.2}
                        />
                        Prenota di nuovo
                    </Link>
                </span>
            </div>

            {writing && (
                <div className="md:ml-15.5">
                    <ReviewForm
                        processing={processing}
                        error={error}
                        onCancel={() => {
                            setWriting(false);
                            setError(undefined);
                        }}
                        onPublish={publish}
                    />
                </div>
            )}
        </li>
    );
}
