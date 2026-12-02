import { useRef } from 'react';
import type { PointerEvent } from 'react';

/** How far the finger travels sideways before it counts as a swipe. */
const SWIPE_PX = 60;
/** Sideways at least this much more than up or down: not a scroll. */
const RATIO = 1.5;

/**
 * A swipe of the finger left or right over an area (the calendar: the next
 * or the previous period). Only touch: the mouse drags and selects as usual.
 * Scrolling up and down keeps working (touch-action: pan-y), and a swipe that
 * starts on something that scrolls sideways, or on [data-no-swipe], is left
 * to it.
 *
 * `onSwipe(1)` for a swipe to the left (forward), `onSwipe(-1)` to the right.
 */
export function useHorizontalSwipe(onSwipe: (step: -1 | 1) => void) {
    const start = useRef<{ x: number; y: number } | null>(null);

    const onPointerDown = (event: PointerEvent<HTMLElement>) => {
        start.current =
            event.pointerType === 'touch' &&
            !startsOnOwnSwipe(event.target, event.currentTarget)
                ? { x: event.clientX, y: event.clientY }
                : null;
    };

    const onPointerUp = (event: PointerEvent<HTMLElement>) => {
        const from = start.current;
        start.current = null;

        if (from === null) {
            return;
        }

        const dx = event.clientX - from.x;
        const dy = event.clientY - from.y;

        if (Math.abs(dx) >= SWIPE_PX && Math.abs(dx) > Math.abs(dy) * RATIO) {
            onSwipe(dx < 0 ? 1 : -1);
        }
    };

    const onPointerCancel = () => {
        start.current = null;
    };

    return {
        onPointerDown,
        onPointerUp,
        onPointerCancel,
        style: { touchAction: 'pan-y' } as const,
    };
}

/** On [data-no-swipe] or on something that scrolls sideways by itself. */
function startsOnOwnSwipe(target: EventTarget, area: Element): boolean {
    let node = target instanceof Element ? target : null;

    while (node && node !== area) {
        if (node.hasAttribute('data-no-swipe')) {
            return true;
        }

        const overflow = getComputedStyle(node).overflowX;

        if (
            (overflow === 'auto' || overflow === 'scroll') &&
            node.scrollWidth > node.clientWidth
        ) {
            return true;
        }

        node = node.parentElement;
    }

    return false;
}
