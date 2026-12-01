import { router } from '@inertiajs/react';
import { useId, useState } from 'react';
import TrainerClientRecordsController from '@/actions/App/Http/Controllers/TrainerClientRecordsController';
import {
    brandFilledButtonClassName,
    greyPillButtonClassName,
    noteClassName,
    sectionTitleClassName,
    textFieldClassName,
} from '@/components/trainer/ui/styles';
import { formatAgo } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { TrainerClient } from '@/types';

/** As in TrainerClient::SHARED_NOTE_MAX. */
const SHARED_NOTE_MAX = 500;

/**
 * "Nota per il cliente": a few lines the client reads on top of their
 * "Panoramica", with a notice in the bell. Not a chat: the client doesn't
 * answer here. Only for who has an account.
 */
export default function SharedNote({ client }: { client: TrainerClient }) {
    const titleId = useId();
    const fieldId = useId();
    const [note, setNote] = useState(client.sharedNote ?? '');
    const [error, setError] = useState<string | undefined>();
    const [processing, setProcessing] = useState(false);
    const [now] = useState(() => new Date());
    const firstName = client.name.split(' ')[0];
    const dirty = note !== (client.sharedNote ?? '');

    const save = () =>
        router.patch(
            TrainerClientRecordsController.update.url(client.recordId),
            { shared_note: note },
            {
                preserveScroll: true,
                preserveState: true,
                onStart: () => setProcessing(true),
                onFinish: () => setProcessing(false),
                onSuccess: () => setError(undefined),
                onError: (errors) => setError(errors.shared_note),
            },
        );

    return (
        <section aria-labelledby={titleId} className="flex flex-col gap-3">
            <div className="flex flex-col gap-1">
                <h3 id={titleId} className={sectionTitleClassName}>
                    Nota per {firstName}
                </h3>
                <p className={noteClassName}>
                    La legge nella sua Panoramica e riceve un avviso.
                    {client.sharedNoteAt &&
                        ` Ultima modifica ${formatAgo(client.sharedNoteAt, now)}.`}
                </p>
            </div>
            <label htmlFor={fieldId} className="sr-only">
                Nota per {firstName}
            </label>
            <textarea
                id={fieldId}
                value={note}
                onChange={(event) => setNote(event.target.value)}
                maxLength={SHARED_NOTE_MAX}
                rows={3}
                placeholder="Es. Ottima settimana! Per giovedì porta le scarpe da corsa."
                aria-invalid={!!error}
                className={cn(
                    textFieldClassName,
                    'min-h-24 resize-y py-3 leading-5.5',
                )}
            />
            {error && <p className="text-sm text-destructive">{error}</p>}
            <div className="flex flex-wrap items-center justify-end gap-2">
                <span className="mr-auto text-xs text-muted-foreground tabular-nums">
                    {note.length}/{SHARED_NOTE_MAX}
                </span>
                {dirty && (
                    <button
                        type="button"
                        onClick={() => setNote(client.sharedNote ?? '')}
                        className={greyPillButtonClassName}
                    >
                        Annulla
                    </button>
                )}
                <button
                    type="button"
                    disabled={!dirty || processing}
                    onClick={save}
                    className={brandFilledButtonClassName}
                >
                    {note.trim() === '' && client.sharedNote
                        ? 'Togli la nota'
                        : 'Invia la nota'}
                </button>
            </div>
        </section>
    );
}
