import { useEffect, useRef, useState } from 'react';
import type { MouseEvent, PointerEvent } from 'react';

/** Held this long without moving: the menu of the message. */
const HOLD_MS = 450;

/** A finger moving more than this is a scroll or a swipe, not a hold. */
const MOVE_PX = 10;

/** Swiped right this far: "Rispondi". */
export const SWIPE_REPLY_PX = 60;

/**
 * The gestures of a bubble, as on WhatsApp: hold it (or right click) for
 * the menu, swipe it right to answer. The click that ends a hold does not
 * open the photo or a link.
 */
export function useMessageGestures({
    onHold,
    onSwipe,
}: {
    /** None: the hold is left to the phone (the menu of iOS on a photo or a file). */
    onHold?: (element: HTMLElement) => void;
    onSwipe?: () => void;
}) {
    const timer = useRef<number | null>(null);
    const start = useRef<{ x: number; y: number } | null>(null);
    const held = useRef(false);
    const swiping = useRef(false);
    const [offset, setOffset] = useState(0);

    const stopTimer = () => {
        if (timer.current !== null) {
            window.clearTimeout(timer.current);
            timer.current = null;
        }
    };

    useEffect(() => stopTimer, []);

    const end = () => {
        stopTimer();
        start.current = null;

        if (swiping.current) {
            swiping.current = false;

            if (offset >= SWIPE_REPLY_PX) {
                onSwipe?.();
            }

            setOffset(0);
        }
    };

    return {
        offset,
        handlers: {
            onPointerDown: (event: PointerEvent<HTMLElement>) => {
                // The mouse uses the right click (onContextMenu).
                if (event.pointerType === 'mouse') {
                    return;
                }

                held.current = false;
                start.current = { x: event.clientX, y: event.clientY };
                const element = event.currentTarget;
                stopTimer();

                if (!onHold) {
                    return;
                }

                timer.current = window.setTimeout(() => {
                    held.current = true;
                    start.current = null;
                    navigator.vibrate?.(10);
                    onHold(element);
                }, HOLD_MS);
            },
            onPointerMove: (event: PointerEvent<HTMLElement>) => {
                if (start.current === null) {
                    return;
                }

                const dx = event.clientX - start.current.x;
                const dy = event.clientY - start.current.y;

                if (Math.abs(dx) > MOVE_PX || Math.abs(dy) > MOVE_PX) {
                    stopTimer();
                }

                if (
                    onSwipe &&
                    (swiping.current || (dx > MOVE_PX && Math.abs(dy) < dx))
                ) {
                    swiping.current = true;
                    setOffset(Math.max(0, Math.min(dx, SWIPE_REPLY_PX + 20)));
                }
            },
            onPointerUp: end,
            onPointerCancel: end,
            onContextMenu: (event: MouseEvent<HTMLElement>) => {
                if (!onHold) {
                    return;
                }

                event.preventDefault();

                // A hold on Android also fires it: the menu is already open.
                if (!held.current) {
                    onHold(event.currentTarget);
                }
            },
            onClickCapture: (event: MouseEvent<HTMLElement>) => {
                if (held.current) {
                    held.current = false;
                    event.preventDefault();
                    event.stopPropagation();
                }
            },
        },
    };
}
