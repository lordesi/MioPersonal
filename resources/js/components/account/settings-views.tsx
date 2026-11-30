import { Link, router } from '@inertiajs/react';
import type { InertiaLinkProps } from '@inertiajs/react';
import { ChevronLeft } from 'lucide-react';
import {
    useEffect,
    useId,
    useRef,
    useState,
    useSyncExternalStore,
} from 'react';
import type { ReactNode } from 'react';
import {
    areaSectionTitleClassName,
    areaTitleClassName,
} from '@/components/mp/area-bits';

/*
 * From 1280px the list and the open page sit side by side: below, with the
 * side menu of the area, the page would be too narrow.
 */
const WIDE_QUERY = '(min-width: 1280px)';

function subscribeWide(callback: () => void): () => void {
    const query = window.matchMedia(WIDE_QUERY);
    query.addEventListener('change', callback);

    return () => query.removeEventListener('change', callback);
}

/** True on wide screens: the page opens next to the list. */
export function useWideSettings(): boolean {
    return useSyncExternalStore(
        subscribeWide,
        () => window.matchMedia(WIDE_QUERY).matches,
        () => false,
    );
}

/**
 * The page of "Impostazioni" open in the address ("#notifiche"). Phones:
 * the list or the page, pushed in the history so the back button of the
 * phone goes back to the list. Wide screens: always a page open next to the
 * list (the first one when the address has none), switched without filling
 * the history. `aliases`: older links ("#accesso").
 */
export function useSettingsView<View extends string>(
    views: readonly View[],
    aliases: Record<string, View | null> = {},
): { view: View | null; open: (next: View | null) => void; wide: boolean } {
    const [view, setView] = useState<View | null>(null);
    const wide = useWideSettings();
    // Constants of the pages: read once.
    const known = useRef({ views, aliases });

    useEffect(() => {
        const read = () => {
            const key = window.location.hash.replace('#', '');
            const { views: all, aliases: older } = known.current;

            if ((all as readonly string[]).includes(key)) {
                setView(key as View);
            } else {
                setView(older[key] ?? null);
            }
        };

        read();
        window.addEventListener('hashchange', read);

        return () => window.removeEventListener('hashchange', read);
    }, []);

    // A save comes back to the address without "#…": the open page goes back in it.
    const openView = useRef(view);

    useEffect(() => {
        openView.current = view;
    }, [view]);

    useEffect(() => {
        const path = window.location.pathname;

        // After the visit has written the new address.
        return router.on('finish', () =>
            window.setTimeout(() => {
                const current = openView.current;

                if (
                    current !== null &&
                    window.location.hash === '' &&
                    window.location.pathname === path
                ) {
                    window.history.replaceState(
                        window.history.state,
                        '',
                        `#${current}`,
                    );
                }
            }),
        );
    }, []);

    const open = (next: View | null) => {
        if (wide) {
            const target = next ?? views[0];
            window.history.replaceState(window.history.state, '', `#${target}`);
            setView(target);

            return;
        }

        if (next === null) {
            if (window.location.hash !== '') {
                window.history.back();
            }

            setView(null);

            return;
        }

        window.history.pushState(window.history.state, '', `#${next}`);
        setView(next);
        window.scrollTo({ top: 0 });
    };

    return { view: wide ? (view ?? views[0]) : view, open, wide };
}

type SettingsShellProps = {
    wide: boolean;
    /** "‹ Profilo" over the title, on phones. */
    backHref: InertiaLinkProps['href'];
    /** The groups of rows. */
    list: ReactNode;
    /** The title of the open page; null: only the list (phones). */
    title: string | null;
    onBack: () => void;
    /** The open page. */
    children: ReactNode;
};

/**
 * "Impostazioni": on phones the list or one page ("‹ Impostazioni"); on wide
 * screens the list on the left and the open page on the right.
 */
export function SettingsShell({
    wide,
    backHref,
    list,
    title,
    onBack,
    children,
}: SettingsShellProps) {
    const titleId = useId();

    if (wide) {
        return (
            <>
                <h1 className={areaTitleClassName}>Impostazioni</h1>
                <div className="grid grid-cols-[minmax(0,340px)_minmax(0,1fr)] items-start gap-12">
                    <div className="flex flex-col gap-8">{list}</div>
                    <section
                        aria-labelledby={titleId}
                        className="flex max-w-170 min-w-0 flex-col gap-6 border-l border-separator pl-12"
                    >
                        <h2 id={titleId} className={areaSectionTitleClassName}>
                            {title}
                        </h2>
                        {children}
                    </section>
                </div>
            </>
        );
    }

    if (title !== null) {
        return (
            <div className="flex max-w-170 flex-col gap-6">
                <div className="flex flex-col gap-1">
                    <button
                        type="button"
                        onClick={onBack}
                        className="-ml-1 inline-flex min-h-11 items-center gap-1 self-start text-base font-semibold text-brand outline-none hover:text-brand-hover focus-visible:ring-2 focus-visible:ring-ring"
                    >
                        <ChevronLeft aria-hidden="true" className="size-5" />
                        Impostazioni
                    </button>
                    <h1 className={areaTitleClassName}>{title}</h1>
                </div>
                {children}
            </div>
        );
    }

    return (
        <>
            <div className="flex flex-col gap-1">
                <Link
                    href={backHref}
                    className="-ml-1 inline-flex min-h-11 items-center gap-1 self-start text-base font-semibold text-brand outline-none hover:text-brand-hover focus-visible:ring-2 focus-visible:ring-ring md:hidden"
                >
                    <ChevronLeft aria-hidden="true" className="size-5" />
                    Profilo
                </Link>
                <h1 className={areaTitleClassName}>Impostazioni</h1>
            </div>
            <div className="flex max-w-170 flex-col gap-8">{list}</div>
        </>
    );
}
