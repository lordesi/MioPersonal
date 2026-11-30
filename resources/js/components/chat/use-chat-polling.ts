import { useEffect, useRef } from 'react';
import { fetchNewMessages, POLL_MS } from '@/lib/chat';
import type { PollResult } from '@/lib/chat';

/**
 * Asks for the new messages of the open conversation every few seconds.
 * Paused while the tab is hidden, and right away again when it comes back.
 * A failed request is simply tried again at the next tick.
 */
export function useChatPolling(
    recordId: number,
    lastId: number,
    /** Server time of the page (ChatThread.now): the edits from then on. */
    since: number | null,
    onPoll: (result: PollResult) => void,
): void {
    const last = useRef(lastId);
    const from = useRef(since);
    const handler = useRef(onPoll);

    useEffect(() => {
        last.current = lastId;
        handler.current = onPoll;
    });

    useEffect(() => {
        from.current = since;
        // Only for a new conversation: the poll moves it on.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [recordId]);

    useEffect(() => {
        let busy = false;
        let stopped = false;

        const tick = async () => {
            if (busy || document.hidden) {
                return;
            }

            busy = true;

            try {
                const result = await fetchNewMessages(
                    recordId,
                    last.current,
                    from.current,
                );

                if (result.now !== null) {
                    from.current = result.now;
                }

                // Also without new messages: "Visto" and "sta scrivendo…" change on their own.
                if (!stopped) {
                    handler.current(result);
                }
            } catch {
                // Offline for a moment: the next tick tries again.
            } finally {
                busy = false;
            }
        };

        const timer = window.setInterval(tick, POLL_MS);
        const onVisible = () => {
            if (!document.hidden) {
                void tick();
            }
        };

        document.addEventListener('visibilitychange', onVisible);

        return () => {
            stopped = true;
            window.clearInterval(timer);
            document.removeEventListener('visibilitychange', onVisible);
        };
    }, [recordId]);
}
