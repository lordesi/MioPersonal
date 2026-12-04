import { Link, router } from '@inertiajs/react';
import type { LucideIcon } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { MouseEvent, PointerEvent } from 'react';
import { EASE_IOS, prefersReducedMotion } from '@/lib/motion';
import { tabBarPrefetch } from '@/lib/prefetch';
import { isIos } from '@/lib/pwa';
import { cn } from '@/lib/utils';

export type AreaTab = {
    key: string;
    label: string;
    icon: LucideIcon;
    href: string;
    /** "Inbox, 2 non lette": read by the screen readers. */
    ariaLabel?: string;
    /** A turquoise dot: something new inside. */
    dot?: boolean;
};

type AreaTabBarProps = {
    tabs: AreaTab[];
    current: string | null;
    /** e.g. `md:hidden` on the public pages, which have no side menu. */
    className?: string;
};

/** How long the grey fill takes to reach the tab chosen. */
const SLIDE_MS = 380;

/**
 * Where the grey fill was going, kept across pages: a page of another area
 * draws its own tab bar (e.g. the client's "Home" and "Cerca"), and the
 * fill goes on from there instead of appearing on the new tab.
 */
let lastSlide: {
    tabs: string;
    from: number;
    to: number;
    at: number;
} | null = null;

/** The fill's place: one tab and the 2px gap per step. */
const offset = (index: number) => `calc(${index} * (100% + 2px)) 0`;

/*
 * iPhone and iPad: the "liquid glass" of the iOS tab bars (WhatsApp, Foto…).
 * The fill is a drop of glass: it swells and lightens while it moves, it
 * stretches the way it goes and lands with a small spring; held down it lifts
 * and follows the finger, and the tab under it is chosen on letting go.
 * Elsewhere (Android, computers) the plain slide above.
 */

/** How long the drop takes to land on the tab chosen. */
const LIQUID_MS = 600;

/** A spring with a small overshoot (8%), as CSS `linear()`. */
const SPRING =
    'linear(0, 0.028, 0.102, 0.204, 0.322, 0.444, 0.564, 0.676, 0.775, 0.859, 0.929, 0.984, 1.025, 1.054, 1.072, 1.081, 1.084, 1.081, 1.075, 1.066, 1.056, 1.046, 1.036, 1.026, 1.018, 1.011, 1.006, 1.001, 0.998, 0.995, 1)';

/** The drop at rest: the grey fill. */
const REST: Keyframe = {
    scale: '1 1',
    backgroundColor: '#8e92993d',
    boxShadow:
        'inset 0 0 0 1px rgba(255,255,255,0), inset 0 1px 1px rgba(255,255,255,0), 0 0 0 rgba(0,0,0,0)',
};

/** The drop lifted (held, or on its way): bigger, clearer, with a rim of light. */
const LIFTED: Keyframe = {
    scale: '1.16 1.12',
    backgroundColor: 'rgba(237,238,240,0.13)',
    boxShadow:
        'inset 0 0 0 1px rgba(255,255,255,0.22), inset 0 1px 1px rgba(255,255,255,0.4), 0 8px 24px rgba(0,0,0,0.45)',
};

/** Lifts the drop where it is (a finger down on the bar). */
function lift(element: HTMLElement): Animation {
    return element.animate([REST, LIFTED], {
        duration: 180,
        easing: EASE_IOS,
        fill: 'forwards',
    });
}

/**
 * The drop goes from `from` to `to` (two `translate` values): it swells and
 * stretches on the way, then lands. `lifted`: it starts already lifted.
 */
function liquidSlide(
    element: HTMLElement,
    from: string,
    to: string,
    lifted: boolean,
): Animation[] {
    element.getAnimations().forEach((animation) => animation.cancel());
    const moving = from !== to;

    return [
        element.animate([{ translate: from }, { translate: to }], {
            duration: LIQUID_MS,
            easing: SPRING,
        }),
        element.animate(
            [
                lifted ? LIFTED : REST,
                ...(moving
                    ? [{ ...LIFTED, scale: '1.3 1.1', offset: 0.3 }]
                    : []),
                REST,
            ],
            { duration: moving ? LIQUID_MS : 420, easing: 'ease-out' },
        ),
    ];
}

/**
 * The tab bar of the areas on phones (MioPersonal.TabBar): a glass pill at
 * the bottom, icon and name for each place; the current one in turquoise on
 * a grey fill. The fill slides to the tab tapped at once (before the page
 * arrives), and the page changes with a short slide (app.css, "From a tab
 * to another").
 */
export default function AreaTabBar({
    tabs,
    current,
    className,
}: AreaTabBarProps) {
    // The tab tapped, until its page arrives (or the visit stops).
    const [pending, setPending] = useState<string | null>(null);
    const [seenCurrent, setSeenCurrent] = useState(current);

    if (seenCurrent !== current) {
        setSeenCurrent(current);
        setPending(null);
    }

    const shown = pending ?? current;
    const index = tabs.findIndex((tab) => tab.key === shown);
    const signature = tabs.map((tab) => tab.key).join('|');
    const fill = useRef<HTMLSpanElement>(null);
    const lastIndex = useRef(index);

    // A visit that did not arrive (cancelled, failed): back to the real tab.
    useEffect(
        () =>
            router.on('finish', (event) => {
                if (!event.detail.visit.completed) {
                    setPending(null);
                }
            }),
        [],
    );

    const appeared = useRef(false);

    // A new tab bar (another area's page): the fill goes on from where it was.
    // Only when the tab bar appears: later moves are CSS transitions.
    useLayoutEffect(() => {
        if (appeared.current) {
            return;
        }

        appeared.current = true;
        const element = fill.current;
        const last = lastSlide;

        if (
            !element ||
            !last ||
            last.tabs !== signature ||
            index < 0 ||
            prefersReducedMotion()
        ) {
            return;
        }

        const elapsed = performance.now() - last.at;
        // Still sliding to this tab: the same slide, from where it is now.
        const from =
            last.to === index
                ? elapsed < SLIDE_MS
                    ? last.from
                    : null
                : last.to;

        if (from === null || from < 0 || from === index) {
            return;
        }

        const slides = isIos()
            ? liquidSlide(element, offset(from), offset(index), false)
            : [
                  element.animate(
                      [
                          { translate: offset(from) },
                          { translate: offset(index) },
                      ],
                      { duration: SLIDE_MS, easing: EASE_IOS },
                  ),
              ];

        if (last.to === index) {
            slides.forEach((slide) => (slide.currentTime = elapsed));
        }
    }, [index, signature]);

    const [ios, setIos] = useState(false);

    useEffect(() => setIos(isIos() && !prefersReducedMotion()), []);

    /**
     * iOS: the finger on the bar. `x` where it went down, `moved` once it
     * drags the drop, `from` the drop's place when the tab changes after it.
     */
    const press = useRef<{
        x: number;
        moved: boolean;
        lifted: Animation | null;
    } | null>(null);
    const dragFrom = useRef<string | null>(null);
    // A drag just ended: the click that follows it is not a tap.
    const dragged = useRef(false);
    const shownIndex = useRef(index);

    // iOS: the drop moves with its own animation (no CSS transition).
    useLayoutEffect(() => {
        const element = fill.current;
        const before = shownIndex.current;
        shownIndex.current = index;

        if (!ios || !element || index < 0 || before === index) {
            dragFrom.current = null;

            return;
        }

        const from = dragFrom.current ?? offset(Math.max(before, 0));
        const lifted = dragFrom.current !== null || press.current !== null;
        dragFrom.current = null;
        liquidSlide(element, from, offset(index), lifted);
    }, [index, ios]);

    useEffect(() => {
        if (lastIndex.current !== index || lastSlide?.tabs !== signature) {
            lastSlide = {
                tabs: signature,
                from: lastIndex.current,
                to: index,
                at: performance.now(),
            };
            lastIndex.current = index;
        }
    }, [index, signature]);

    const go = (key: string, to: number) => {
        // The page slides in from the side of the tab tapped.
        document.documentElement.style.setProperty(
            '--mp-nav-dir',
            to < index ? '-1' : '1',
        );
        setPending(key);
    };

    const choose = (event: MouseEvent, key: string, to: number) => {
        // Dragged on iOS: the tab was chosen on letting go (see `release`).
        if (dragged.current) {
            event.preventDefault();
            dragged.current = false;

            return;
        }

        // A new tab or window: this page stays.
        if (
            event.button !== 0 ||
            event.metaKey ||
            event.ctrlKey ||
            event.shiftKey ||
            event.altKey
        ) {
            return;
        }

        go(key, to);
    };

    /** The tab under the finger and the drop's place there, in pixels. */
    const measure = (clientX: number) => {
        const bar = fill.current?.parentElement;
        const element = fill.current;

        if (!bar || !element) {
            return null;
        }

        const box = bar.getBoundingClientRect();
        const width = element.offsetWidth;
        const inner = box.width - 8;
        const x = Math.min(
            Math.max(clientX - box.left - 4 - width / 2, 0),
            inner - width,
        );

        return {
            x,
            tab: Math.min(
                tabs.length - 1,
                Math.max(0, Math.round(x / (width + 2))),
            ),
        };
    };

    const down = (event: PointerEvent<HTMLElement>) => {
        if (!ios || !event.isPrimary || index < 0 || !fill.current) {
            return;
        }

        dragged.current = false;
        press.current = {
            x: event.clientX,
            moved: false,
            lifted: lift(fill.current),
        };
    };

    const move = (event: PointerEvent<HTMLElement>) => {
        const current = press.current;
        const element = fill.current;

        if (!current || !element) {
            return;
        }

        if (!current.moved && Math.abs(event.clientX - current.x) < 8) {
            return;
        }

        if (!current.moved) {
            current.moved = true;
            event.currentTarget.setPointerCapture(event.pointerId);
        }

        const place = measure(event.clientX);

        if (place) {
            element.style.translate = `${place.x}px 0`;
        }
    };

    const release = (event: PointerEvent<HTMLElement>) => {
        const current = press.current;
        const element = fill.current;
        press.current = null;

        if (!current || !element) {
            return;
        }

        const place = current.moved ? measure(event.clientX) : null;
        const from = current.moved ? element.style.translate : offset(index);
        // Where React has it: the tab's place (the new one comes with the page).
        element.style.translate = offset(index);

        if (place && event.type === 'pointerup' && place.tab !== index) {
            dragged.current = true;
            dragFrom.current = from;
            const tab = tabs[place.tab];

            go(tab.key, place.tab);
            router.visit(tab.href, { viewTransition: true });

            return;
        }

        dragged.current = current.moved;
        // A tap on another tab: the click moves the drop, still lifted.
        if (!current.moved && event.type === 'pointerup') {
            const tapped = (event.target as Element).closest('a');
            const position = tapped
                ? Array.from(tapped.parentElement?.children ?? [])
                      .filter((child) => child.tagName === 'A')
                      .indexOf(tapped)
                : -1;

            if (position >= 0 && position !== index) {
                dragFrom.current = offset(index);
                // No visit after all (e.g. a new window): back down.
                window.setTimeout(() => {
                    if (dragFrom.current !== null) {
                        dragFrom.current = null;
                        liquidSlide(element, from, from, true);
                    }
                }, 250);

                return;
            }
        }

        // Back down where it was (or to its tab, after a drag to nowhere new).
        liquidSlide(element, from, offset(index), true);
    };

    return (
        <div
            className={cn(
                'pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-4 pb-[calc(0.5rem+env(safe-area-inset-bottom))]',
                className,
            )}
        >
            <nav
                aria-label="Navigazione principale"
                onPointerDown={down}
                onPointerMove={move}
                onPointerUp={release}
                onPointerCancel={release}
                className="mp-tab-bar pointer-events-auto relative flex min-h-16 w-full max-w-105 touch-pan-y gap-0.5 rounded-full border border-[#edeef014] bg-glass p-1 shadow-[inset_0_1px_0_0_rgba(237,238,240,0.08),0_8px_32px_-8px_rgba(0,0,0,0.7)] backdrop-blur-[24px] backdrop-saturate-[1.8] select-none [-webkit-touch-callout:none] [view-transition-name:mp-tab-bar]"
            >
                <span
                    ref={fill}
                    aria-hidden="true"
                    className={cn(
                        'absolute inset-y-1 left-1 rounded-full bg-[#8e92993d] transition-[translate,opacity] ease-ios motion-reduce:transition-none',
                        index < 0 && 'opacity-0',
                    )}
                    style={{
                        width: `calc((100% - 0.5rem - ${(tabs.length - 1) * 2}px) / ${tabs.length})`,
                        translate: offset(Math.max(index, 0)),
                        // iOS: moved by liquidSlide, only the fade is a transition.
                        transitionDuration: `${SLIDE_MS}ms`,
                        transitionProperty: ios ? 'opacity' : undefined,
                    }}
                />
                {tabs.map((tab, position) => {
                    const active = tab.key === shown;

                    return (
                        <Link
                            prefetch={tabBarPrefetch}
                            data-prefetch="mount"
                            key={tab.key}
                            href={tab.href}
                            viewTransition
                            onClick={(event) =>
                                choose(event, tab.key, position)
                            }
                            aria-label={tab.ariaLabel}
                            aria-current={
                                tab.key === current ? 'page' : undefined
                            }
                            className={cn(
                                'group/tab relative flex min-w-11 flex-1 flex-col items-center justify-center gap-0.5 rounded-full text-[11px] leading-3.25 tracking-[0.06px] transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
                                active
                                    ? 'font-semibold text-brand'
                                    : 'font-medium text-foreground',
                            )}
                        >
                            <tab.icon
                                aria-hidden="true"
                                className={cn(
                                    'size-6 transition-[scale] duration-150 ease-out-soft group-active/tab:scale-90',
                                    active &&
                                        'animate-[mp-tab-pop_340ms_var(--ease-ios)]',
                                )}
                                strokeWidth={active ? 2.25 : 1.75}
                            />
                            <span
                                aria-hidden={tab.ariaLabel ? true : undefined}
                            >
                                {tab.label}
                            </span>
                            {tab.dot && (
                                <span
                                    aria-hidden="true"
                                    className="absolute top-2 left-[calc(50%+7px)] size-2.25 rounded-full bg-brand shadow-[0_0_0_2px_#000]"
                                />
                            )}
                        </Link>
                    );
                })}
            </nav>
        </div>
    );
}
