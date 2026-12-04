import { Link } from '@inertiajs/react';
import type { LucideIcon } from 'lucide-react';
import {
    Building2,
    Bug,
    Calendar,
    CalendarDays,
    ChartColumn,
    ChartLine,
    Dumbbell,
    Euro,
    Flag,
    History,
    House,
    List,
    Mail,
    Settings,
    ShieldCheck,
    Star,
    Users,
} from 'lucide-react';
import BrandLogo from '@/components/layout/brand-logo';
import UserAvatar from '@/components/shared/user-avatar';
import { useAdminCan } from '@/lib/admin-permissions';
import { useFeatures, withFeatures } from '@/lib/features';
import type { FeatureName } from '@/lib/features';
import { cn } from '@/lib/utils';
import { home } from '@/routes';
import {
    analytics,
    audit,
    bookings,
    catalog,
    events,
    financials,
    messages,
    overview,
    problems,
    reports,
    reviews,
    settings,
    stats,
    trainers,
    users,
    verification,
    gymVerification,
} from '@/routes/admin';
import type { AdminAreaData, AdminPermission } from '@/types';
import { hoverPrefetch } from '@/lib/prefetch';

export type AdminSection =
    | 'overview'
    | 'analytics'
    | 'stats'
    | 'financials'
    | 'verification'
    | 'gym-verification'
    | 'messages'
    | 'problems'
    | 'bookings'
    | 'users'
    | 'trainers'
    | 'reports'
    | 'reviews'
    | 'events'
    | 'catalog'
    | 'audit'
    | 'settings';

type BadgeKey =
    | 'verificationCount'
    | 'gymVerificationCount'
    | 'unreadMessages'
    | 'openProblems'
    | 'openReports';

type NavItem = {
    section: AdminSection;
    title: string;
    icon: LucideIcon;
    href: () => string;
    badge?: BadgeKey;
    /** Hidden without it (the route answers 403 anyway). */
    permission: AdminPermission;
    /** Hidden while that part of the site is off (lib/features.ts). */
    feature?: FeatureName;
};

/** The menu, by area: the founders' control center. */
const groups: { title: string | null; items: NavItem[] }[] = [
    {
        title: null,
        items: [
            {
                section: 'overview',
                title: 'Panoramica',
                icon: House,
                href: overview.url,
                permission: 'overview.view',
            },
        ],
    },
    {
        title: 'Persone',
        items: [
            {
                section: 'users',
                title: 'Utenti',
                icon: Users,
                href: users.url,
                permission: 'users.view',
            },
            {
                section: 'trainers',
                title: 'Trainer',
                icon: Dumbbell,
                href: trainers.url,
                permission: 'users.view',
            },
            {
                section: 'verification',
                title: 'Verifica trainer',
                icon: ShieldCheck,
                href: verification.url,
                badge: 'verificationCount',
                permission: 'profiles.verify',
            },
            {
                section: 'gym-verification',
                title: 'Verifica palestre',
                icon: Building2,
                href: gymVerification.url,
                badge: 'gymVerificationCount',
                permission: 'profiles.verify',
                feature: 'gyms',
            },
        ],
    },
    {
        title: 'Marketplace',
        items: [
            {
                section: 'bookings',
                title: 'Prenotazioni',
                icon: Calendar,
                href: bookings.url,
                permission: 'users.view',
            },
        ],
    },
    {
        title: 'Numeri',
        items: [
            {
                section: 'analytics',
                title: 'Analisi',
                icon: ChartLine,
                href: analytics.url,
                permission: 'analytics.view',
            },
            {
                section: 'stats',
                title: 'Statistiche 30 giorni',
                icon: ChartColumn,
                href: stats.url,
                permission: 'analytics.view',
            },
            {
                section: 'financials',
                title: 'Finanze',
                icon: Euro,
                href: financials.url,
                permission: 'financials.view',
            },
        ],
    },
    {
        title: 'Assistenza',
        items: [
            {
                section: 'messages',
                title: 'Messaggi',
                icon: Mail,
                href: messages.url,
                badge: 'unreadMessages',
                permission: 'support.handle',
            },
            {
                section: 'problems',
                title: 'Problemi segnalati',
                icon: Bug,
                href: problems.url,
                badge: 'openProblems',
                permission: 'support.handle',
            },
            {
                section: 'reports',
                title: 'Segnalazioni',
                icon: Flag,
                href: reports.url,
                badge: 'openReports',
                permission: 'content.moderate',
            },
            {
                section: 'reviews',
                title: 'Recensioni',
                icon: Star,
                href: reviews.url,
                permission: 'content.moderate',
            },
            {
                section: 'events',
                title: 'Eventi',
                icon: CalendarDays,
                href: events.url,
                permission: 'content.moderate',
                feature: 'events',
            },
        ],
    },
    {
        title: 'Sistema',
        items: [
            {
                section: 'audit',
                title: 'Registro attività',
                icon: History,
                href: audit.url,
                permission: 'audit.view',
            },
            {
                section: 'catalog',
                title: 'Discipline e città',
                icon: List,
                href: catalog.url,
                permission: 'catalog.manage',
            },
            {
                section: 'settings',
                title: 'Impostazioni e team',
                icon: Settings,
                href: settings.url,
                permission: 'overview.view',
            },
        ],
    },
];

const sections = groups.flatMap((group) => group.items);

/** The area of a page, for the header: "Numeri", "Persone"…; null for Panoramica. */
export function adminSectionGroup(section?: AdminSection): string | null {
    return (
        groups.find((group) =>
            group.items.some((item) => item.section === section),
        )?.title ?? null
    );
}

/** The page title in the admin header, e.g. "Verifica trainer". */
export function adminSectionTitle(section?: AdminSection): string {
    return sections.find((item) => item.section === section)?.title ?? 'Admin';
}

type AdminNavProps = {
    current?: AdminSection;
    area: AdminAreaData;
};

function NavLinks({
    current,
    area,
    className,
    linkClassName,
    grouped = true,
}: AdminNavProps & {
    className?: string;
    linkClassName?: string;
    /** The group titles: the side menu only. */
    grouped?: boolean;
}) {
    const features = useFeatures();
    const can = useAdminCan();
    const shown = groups
        .map((group) => ({
            ...group,
            items: withFeatures(group.items, features).filter((item) =>
                can(item.permission),
            ),
        }))
        .filter((group) => group.items.length > 0);

    const link = (item: NavItem) => {
        const isActive = item.section === current;
        const badge = item.badge ? area[item.badge] : 0;

        return (
            <Link
                prefetch={hoverPrefetch}
                key={item.section}
                href={item.href()}
                aria-current={isActive ? 'page' : undefined}
                className={cn(
                    'flex h-8.5 shrink-0 items-center gap-2.5 rounded-md px-2.5 text-[13px] transition-colors',
                    isActive
                        ? 'bg-secondary font-semibold text-foreground'
                        : 'font-medium text-muted-foreground hover:bg-secondary/70 hover:text-foreground',
                    linkClassName,
                )}
            >
                <item.icon
                    aria-hidden="true"
                    className={cn(
                        'size-4',
                        isActive ? 'text-foreground' : 'opacity-80',
                    )}
                />
                {item.title}
                {badge > 0 && (
                    <span className="ml-auto flex h-5 min-w-5 items-center justify-center rounded-full bg-foreground px-1.5 text-[11px] font-semibold text-background tabular-nums">
                        {badge}
                    </span>
                )}
            </Link>
        );
    };

    return (
        <nav aria-label="Amministrazione" className={className}>
            {grouped
                ? shown.map((group) => (
                      <div
                          key={group.title ?? 'home'}
                          className="flex flex-col gap-0.5"
                      >
                          {group.title && (
                              <span className="px-2.5 pt-4 pb-1 text-[11px] font-semibold tracking-wider text-muted-foreground/80 uppercase">
                                  {group.title}
                              </span>
                          )}
                          {group.items.map(link)}
                      </div>
                  ))
                : shown.flatMap((group) => group.items).map(link)}
        </nav>
    );
}

function AdminBrand() {
    return (
        <div className="flex items-center gap-2.5">
            <BrandLogo linkToHome={false} />
            <span className="flex h-5 items-center rounded-full bg-primary px-1.75 text-[11px] font-bold text-primary-foreground">
                Admin
            </span>
        </div>
    );
}

type AdminSidebarProps = AdminNavProps & {
    userName: string;
};

/** Side menu of the admin panel, visible from lg up. */
export function AdminSidebar({ current, area, userName }: AdminSidebarProps) {
    return (
        <aside className="sticky top-0 hidden h-screen w-62 shrink-0 flex-col gap-5 border-r bg-background px-3.5 py-5 lg:flex">
            <div className="px-1.5">
                <AdminBrand />
            </div>
            <NavLinks
                current={current}
                area={area}
                className="-mx-1 flex flex-col gap-0.5 overflow-y-auto px-1"
            />
            <div className="mt-auto flex flex-col gap-2.5 rounded-xl border p-3">
                <div className="flex items-center gap-2.5">
                    <UserAvatar name={userName} />
                    <span className="flex flex-col">
                        <span className="text-sm font-semibold">
                            {userName}
                        </span>
                        <span className="text-xs text-muted-foreground">
                            {area.roleLabel ?? 'Admin'}
                        </span>
                    </span>
                </div>
                <Link
                    prefetch={hoverPrefetch}
                    href={home()}
                    className="text-[13px] underline"
                >
                    Vai al sito pubblico
                </Link>
            </div>
        </aside>
    );
}

/**
 * Below lg the panel is not designed (desktop only): logo and a menu that
 * scrolls sideways, so the pages stay usable from a phone.
 */
export function AdminMobileNav({ current, area }: AdminNavProps) {
    return (
        <div className="flex flex-col gap-3 border-b bg-background px-4 pt-3 lg:hidden">
            <AdminBrand />
            <NavLinks
                current={current}
                area={area}
                className="-mx-4 flex gap-1 overflow-x-auto px-4 pb-3"
                linkClassName="h-9 whitespace-nowrap"
                grouped={false}
            />
        </div>
    );
}
