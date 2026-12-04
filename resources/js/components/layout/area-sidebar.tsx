import { Link, router } from '@inertiajs/react';
import type { LucideIcon } from 'lucide-react';
import { Fragment, useEffect, useRef, useState } from 'react';
import { BrandMark } from '@/components/layout/brand-logo';
import { Initials } from '@/components/trainer/ui/bits';
import { hoverPrefetch } from '@/lib/prefetch';
import { cn } from '@/lib/utils';

export type SidebarLink = {
    key: string;
    title: string;
    icon: LucideIcon;
    href: string;
    active?: boolean;
    /** Requests or chats waiting: a dot on the icon, the number when open. */
    count?: number;
    /** What a screen reader says in place of the title, e.g. with the count. */
    ariaLabel?: string;
};

export type SidebarGroup = SidebarLink[];

type AreaSidebarProps = {
    /** The groups of links, divided by a thin line. */
    groups: SidebarGroup[];
    /** Where the logo goes: the home of the area. */
    homeHref: string;
    user: { name: string; avatar?: string | null; role: string };
    profileHref: string;
    profileActive: boolean;
};

/** Collapsed: only the icons. Open: the names too, over the page. */
const COLLAPSED = 'w-19';

/**
 * Text that appears only when the menu is open: on hover (mouse), with the
 * keyboard (Tab on a link), or with the ☰ button (tablets, no hover).
 */
const reveal =
    'opacity-0 transition-opacity duration-200 group-hover/sidebar:opacity-100 group-hover/sidebar:delay-75 group-has-[:focus-visible]/sidebar:opacity-100 group-data-[open=true]/sidebar:opacity-100';

/**
 * The side menu of the reserved areas on tablets and desktop. A narrow rail
 * of icons fixed to the left of the window; with the mouse over it, it opens
 * over the page with the names of the sections. On tablets (no hover) the ☰
 * button opens it; a tap outside, Esc or a new page close it. The layouts
 * keep the room of the narrow rail (w-19), so the page never moves.
 */
export default function AreaSidebar({
    groups,
    homeHref,
    user,
    profileHref,
    profileActive,
}: AreaSidebarProps) {
    const [open, setOpen] = useState(false);
    const ref = useRef<HTMLElement>(null);

    useEffect(() => router.on('navigate', () => setOpen(false)), []);

    useEffect(() => {
        if (!open) {
            return;
        }

        const onPointerDown = (event: PointerEvent) => {
            if (!ref.current?.contains(event.target as Node)) {
                setOpen(false);
            }
        };
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                setOpen(false);
            }
        };

        document.addEventListener('pointerdown', onPointerDown);
        document.addEventListener('keydown', onKeyDown);

        return () => {
            document.removeEventListener('pointerdown', onPointerDown);
            document.removeEventListener('keydown', onKeyDown);
        };
    }, [open]);

    return (
        <aside
            ref={ref}
            data-open={open}
            className={cn(
                'group/sidebar fixed top-4 bottom-4 left-4 z-40 flex transform-gpu flex-col overflow-hidden rounded-[28px] border border-separator bg-[rgba(18,19,21,0.88)] p-3 backdrop-blur-[24px]',
                'transition-[width,box-shadow] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]',
                COLLAPSED,
                'hover:w-68 hover:shadow-[0_24px_64px_-12px_rgba(0,0,0,0.8)] has-[:focus-visible]:w-68 data-[open=true]:w-68 data-[open=true]:shadow-[0_24px_64px_-12px_rgba(0,0,0,0.8)]',
            )}
        >
            <div className="flex h-12 shrink-0 items-center">
                <button
                    type="button"
                    onClick={() => setOpen((value) => !value)}
                    aria-expanded={open}
                    aria-label={open ? 'Chiudi il menu' : 'Apri il menu'}
                    className="flex h-12 w-13 shrink-0 items-center justify-center rounded-[16px] text-white transition-colors outline-none hover:bg-white/6 focus-visible:ring-2 focus-visible:ring-ring"
                >
                    <BrandMark className="h-5 w-8.25" />
                </button>
                <Link
                    prefetch={hoverPrefetch}
                    href={homeHref}
                    aria-label="MioPersonal, home"
                    className={cn(
                        'flex items-center rounded-[10px] px-1 py-1 whitespace-nowrap text-white outline-none focus-visible:ring-2 focus-visible:ring-ring',
                        reveal,
                    )}
                >
                    <span className="text-[19px] leading-6 font-semibold tracking-[-0.45px]">
                        MioPersonal
                    </span>
                </Link>
            </div>

            <nav
                aria-label="Navigazione principale"
                className="-mx-3 mt-4 flex min-h-0 flex-1 [scrollbar-width:none] flex-col overflow-x-hidden overflow-y-auto px-3"
            >
                {groups.map((group, index) => (
                    <Fragment key={group[0]?.key ?? index}>
                        {index > 0 && (
                            <div
                                aria-hidden="true"
                                className="mx-1 my-3 h-px shrink-0 bg-separator"
                            />
                        )}
                        <ul className="flex flex-col gap-1">
                            {group.map((item) => (
                                <li key={item.key}>
                                    <SidebarItem item={item} />
                                </li>
                            ))}
                        </ul>
                    </Fragment>
                ))}
            </nav>

            <div
                aria-hidden="true"
                className="mx-1 my-3 h-px shrink-0 bg-separator"
            />

            <Link
                prefetch={hoverPrefetch}
                href={profileHref}
                aria-label={`Profilo, ${user.name}`}
                aria-current={profileActive ? 'page' : undefined}
                className={cn(
                    'flex h-14 shrink-0 items-center rounded-[18px] transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    profileActive ? 'bg-white/[0.08]' : 'hover:bg-white/5',
                )}
            >
                <span className="flex w-13 shrink-0 items-center justify-center">
                    <Initials
                        name={user.name}
                        src={user.avatar}
                        size={40}
                        className={cn(
                            'text-[14px] font-bold',
                            profileActive
                                ? 'bg-brand text-black'
                                : 'bg-secondary text-foreground',
                            profileActive &&
                                user.avatar &&
                                'shadow-[0_0_0_2px_#121315,0_0_0_4px_var(--brand)]',
                        )}
                    />
                </span>
                <span
                    className={cn(
                        'ml-1.5 flex min-w-0 flex-col whitespace-nowrap',
                        reveal,
                    )}
                >
                    <span className="truncate text-[15px] leading-5 font-semibold tracking-[-0.23px] text-foreground">
                        {user.name}
                    </span>
                    <span className="text-[13px] leading-4 tracking-[-0.08px] text-muted-foreground">
                        {user.role}
                    </span>
                </span>
            </Link>
        </aside>
    );
}

function SidebarItem({ item }: { item: SidebarLink }) {
    const Icon = item.icon;
    const count = item.count ?? 0;

    return (
        <Link
            prefetch={hoverPrefetch}
            href={item.href}
            aria-label={item.ariaLabel}
            aria-current={item.active ? 'page' : undefined}
            className={cn(
                'flex h-12 items-center rounded-[16px] text-[15px] leading-5 tracking-[-0.23px] whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring',
                item.active
                    ? 'bg-white/[0.08] font-semibold text-foreground'
                    : 'font-medium text-muted-foreground hover:bg-white/5 hover:text-foreground',
            )}
        >
            <span className="relative flex w-13 shrink-0 items-center justify-center">
                <Icon
                    aria-hidden="true"
                    className={cn('size-5.5', item.active && 'text-brand')}
                    strokeWidth={item.active ? 2.25 : 1.9}
                />
                {count > 0 && (
                    <span
                        aria-hidden="true"
                        className="absolute -top-0.5 right-3 size-2.25 rounded-full bg-brand shadow-[0_0_0_2px_#121315] transition-opacity group-hover/sidebar:opacity-0 group-has-[:focus-visible]/sidebar:opacity-0 group-data-[open=true]/sidebar:opacity-0"
                    />
                )}
            </span>
            <span className={cn('ml-1.5 truncate', reveal)}>{item.title}</span>
            {count > 0 && (
                <span
                    aria-hidden="true"
                    className={cn(
                        'mr-3 ml-auto flex h-5.5 min-w-5.5 items-center justify-center rounded-full bg-brand px-1.5 text-[12px] font-bold text-black tabular-nums',
                        reveal,
                    )}
                >
                    {count > 99 ? '99+' : count}
                </span>
            )}
        </Link>
    );
}
