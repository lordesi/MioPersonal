import { Link, router } from '@inertiajs/react';
import type { LucideIcon } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { MouseEvent } from 'react';
import { EASE_IOS, prefersReducedMotion } from '@/lib/motion';
import { tabBarPrefetch } from '@/lib/prefetch';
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

        const slide = element.animate(
            [{ translate: offset(from) }, { translate: offset(index) }],
            { duration: SLIDE_MS, easing: EASE_IOS },
        );

        if (last.to === index) {
            slide.currentTime = elapsed;
        }
    }, [index, signature]);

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

    const choose = (event: MouseEvent, key: string, to: number) => {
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

        // The page slides in from the side of the tab tapped.
        document.documentElement.style.setProperty(
            '--mp-nav-dir',
            to < index ? '-1' : '1',
        );
        setPending(key);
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
                className="pointer-events-auto relative flex min-h-16 w-full max-w-105 gap-0.5 rounded-full border border-[#edeef014] bg-glass p-1 shadow-[inset_0_1px_0_0_rgba(237,238,240,0.08),0_8px_32px_-8px_rgba(0,0,0,0.7)] backdrop-blur-[24px] backdrop-saturate-[1.8] [view-transition-name:mp-tab-bar]"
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
                        transitionDuration: `${SLIDE_MS}ms`,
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
