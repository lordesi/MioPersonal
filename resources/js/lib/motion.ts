import { useEffect, useLayoutEffect, useRef, useState } from 'react';

/**
 * The motion of the site, for the scripts: the same values as the tokens in
 * resources/css/app.css (`--ease-ios`, `--motion-*`). The animations
 * themselves are in the CSS; here only what needs measuring or timing.
 */
export const EASE_IOS = 'cubic-bezier(0.32, 0.72, 0, 1)';

export const DURATION = {
    fast: 150,
    base: 220,
    slow: 340,
} as const;

/** "Reduce motion" on the device: the animations become fades or nothing. */
export function prefersReducedMotion(): boolean {
    return (
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
}

/**
 * For Inertia's `viewTransition` on phones: the next screen slides in from
 * the right over the one before (`push`, opening a chat), or slides away to
 * the right showing the one before again (`pop`, back). The CSS is
 * `html[data-mp-nav]` in app.css; the attribute goes once it is done.
 */
export function slideNavigation(direction: 'push' | 'pop') {
    return (transition: ViewTransition) => {
        const root = document.documentElement;
        root.dataset.mpNav = direction;

        const done = () => {
            if (root.dataset.mpNav === direction) {
                delete root.dataset.mpNav;
            }
        };

        transition.finished.then(done, done);
    };
}

/**
 * Keeps showing what was there for `exitMs` after it went away, so it can
 * leave with an animation (CSS on `data-state="closed"`). `leaving` is true
 * in that time.
 *
 * const panel = usePresence(open, 140);
 * {panel.value && <Panel data-state={panel.leaving ? 'closed' : 'open'} />}
 */
export function usePresence<T>(
    value: T | null,
    exitMs: number,
): { value: T | null; leaving: boolean } {
    const [kept, setKept] = useState<T | null>(value);

    // Adjusted while drawing (not in an effect): a new value shows at once.
    if (value !== null && value !== kept) {
        setKept(value);
    }

    useEffect(() => {
        if (value !== null || kept === null) {
            return;
        }

        const timer = window.setTimeout(() => setKept(null), exitMs);

        return () => window.clearTimeout(timer);
    }, [value, kept, exitMs]);

    return {
        value: value ?? kept,
        leaving: value === null && kept !== null,
    };
}

/**
 * True from the first time the element is on screen (a fifth of it), for
 * what animates when it is seen (the bars, `.mp-bars` in app.css).
 *
 * const [ref, shown] = useInView<HTMLUListElement>();
 * <ul ref={ref} data-shown={shown || undefined} className="mp-bars">
 */
export function useInView<T extends Element>(): [
    (element: T | null) => void,
    boolean,
] {
    const [element, setElement] = useState<T | null>(null);
    const [shown, setShown] = useState(false);

    useEffect(() => {
        if (!element || shown) {
            return;
        }

        const observer = new IntersectionObserver(
            (entries) => {
                if (entries.some((entry) => entry.isIntersecting)) {
                    setShown(true);
                }
            },
            { threshold: 0.2 },
        );
        observer.observe(element);

        return () => observer.disconnect();
    }, [element, shown]);

    return [setElement, shown];
}

/** Where each remembered fill was (useSlidingFill's `remember`). */
const fillPlaces = new Map<string, string[]>();

/**
 * Forgets where a remembered fill was: the page that uses it calls this when
 * it closes, so on the next visit the fill starts on its day, without sliding
 * from where it was left last time.
 */
export function forgetSlidingFill(remember: string) {
    fillPlaces.delete(remember);
}

/**
 * The fill behind the chosen option (`.mp-slide-fill` in app.css), for
 * options of different widths: it takes the place and size of the item
 * number `active` (the elements with `data-slide-item` in the container,
 * which must be `relative`, nothing positioned between), sliding there.
 * At first, and when the container changes size, it goes there at once.
 * -1: hidden.
 *
 * `remember`: a name for a fill drawn again from scratch when the choice
 * changes (the days of the calendar, inside the period that slides in):
 * it starts from where the previous one was, and slides from there.
 */
export function useSlidingFill(active: number, remember?: string) {
    const container = useRef<HTMLDivElement>(null);
    const fill = useRef<HTMLSpanElement>(null);
    const placed = useRef(false);

    useLayoutEffect(() => {
        const box = container.current;
        const element = fill.current;

        if (!box || !element) {
            return;
        }

        // The slide is started here (not a CSS transition): a CSS transition
        // also starts when the fill is placed at once while the browser
        // swaps the page (view transitions), and the fill would slide in
        // from the corner every time the page opens.
        const show = (place: string[] | null, instant: boolean) => {
            const now = getComputedStyle(element);
            const from = {
                translate: now.translate,
                width: now.width,
                height: now.height,
                opacity: now.opacity,
            };

            element.getAnimations().forEach((animation) => animation.cancel());
            element.style.opacity = place ? '1' : '0';

            if (place) {
                [
                    element.style.translate,
                    element.style.width,
                    element.style.height,
                ] = place;
            }

            const to = {
                translate: element.style.translate,
                width: element.style.width,
                height: element.style.height,
                opacity: element.style.opacity,
            };

            if (
                instant ||
                (Object.keys(to) as (keyof typeof to)[]).every(
                    (key) => from[key] === to[key],
                )
            ) {
                return;
            }

            const keyframes = prefersReducedMotion()
                ? [{ opacity: from.opacity }, { opacity: to.opacity }]
                : [from, to];

            element.animate(keyframes, {
                duration: DURATION.slow,
                easing: EASE_IOS,
            });
        };

        const place = (instant: boolean) => {
            const item =
                box.querySelectorAll<HTMLElement>('[data-slide-item]')[active];
            const where = item
                ? [
                      `${item.offsetLeft}px ${item.offsetTop}px`,
                      `${item.offsetWidth}px`,
                      `${item.offsetHeight}px`,
                  ]
                : null;

            show(where, instant);

            if (remember && where) {
                fillPlaces.set(remember, where);
            }
        };

        if (!placed.current) {
            const before = remember ? fillPlaces.get(remember) : undefined;

            if (before && !prefersReducedMotion()) {
                show(before, true);
                place(false);
            } else {
                place(true);
            }
        } else {
            place(false);
        }

        placed.current = true;

        // Its first call is only the size of now: the slide just started goes on.
        let measured = false;
        const resize = new ResizeObserver(() => {
            if (measured) {
                place(true);
            }

            measured = true;
        });
        resize.observe(box);

        return () => resize.disconnect();
    }, [active, remember]);

    return { container, fill };
}
