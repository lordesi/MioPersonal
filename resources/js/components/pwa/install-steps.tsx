import { Share } from 'lucide-react';

/**
 * How to add the app by hand, where the browser has no install dialog:
 * Safari on the iPhone (the only place where iOS delivers the push
 * notifications) and Safari on the Mac.
 */
export default function InstallSteps({
    method,
    withNotifications = false,
    numbered = false,
}: {
    method: 'ios' | 'mac-safari';
    /** Third step "…e premi Attiva le notifiche" (logged-in users). */
    withNotifications?: boolean;
    /** Each step in a row with its number in a turquoise disc (the app popup). */
    numbered?: boolean;
}) {
    const listClassName = numbered
        ? 'flex flex-col [counter-reset:step] [&>li]:flex [&>li]:min-h-12 [&>li]:items-center [&>li]:gap-3 [&>li]:py-1.5 [&>li]:[counter-increment:step] [&>li+li]:border-t [&>li+li]:border-border [&>li]:before:flex [&>li]:before:size-7 [&>li]:before:shrink-0 [&>li]:before:items-center [&>li]:before:justify-center [&>li]:before:rounded-full [&>li]:before:bg-brand/14 [&>li]:before:text-[13px] [&>li]:before:font-semibold [&>li]:before:text-brand [&>li]:before:content-[counter(step)]'
        : 'flex list-decimal flex-col gap-1 pl-4.5';

    if (method === 'mac-safari') {
        return (
            <ol className={listClassName}>
                <li>
                    <span>
                        Nella barra dei menu di Safari apri{' '}
                        <strong className="font-semibold">File</strong>
                    </span>
                </li>
                <li>
                    <span>
                        Scegli{' '}
                        <strong className="font-semibold">
                            Aggiungi al Dock
                        </strong>
                    </span>
                </li>
                <li>
                    <span>Apri MioPersonal dal Dock, come le altre app</span>
                </li>
            </ol>
        );
    }

    return (
        <ol className={listClassName}>
            <li>
                <span>
                    In Safari tocca{' '}
                    <Share
                        aria-label="Condividi"
                        className="inline size-4 align-text-bottom"
                    />{' '}
                    <strong className="font-semibold">Condividi</strong>
                </span>
            </li>
            <li>
                <span>
                    Scegli{' '}
                    <strong className="font-semibold">
                        Aggiungi alla schermata Home
                    </strong>
                </span>
            </li>
            <li>
                <span>
                    {withNotifications ? (
                        <>
                            Apri MioPersonal dalla Home e premi{' '}
                            <strong className="font-semibold">
                                Attiva le notifiche
                            </strong>
                        </>
                    ) : (
                        'Apri MioPersonal dalla Home, come le altre app'
                    )}
                </span>
            </li>
        </ol>
    );
}
