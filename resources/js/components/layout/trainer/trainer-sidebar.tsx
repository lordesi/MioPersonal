import { usePage } from '@inertiajs/react';
import {
    Building2,
    CalendarCheck,
    Clock,
    History,
    LifeBuoy,
    Settings,
    Star,
    Tag,
    Ticket,
} from 'lucide-react';
import AreaSidebar from '@/components/layout/area-sidebar';
import type { SidebarGroup } from '@/components/layout/area-sidebar';
import { inboxLabel } from '@/components/layout/client-nav';
import type {
    TrainerNavSection,
    TrainerSection,
} from '@/components/layout/trainer-nav';
import {
    profileNavItem,
    trainerNavItems,
} from '@/components/layout/trainer-nav';
import { useFeatures } from '@/lib/features';
import { show as contactPage } from '@/routes/contact';
import {
    availability,
    events,
    gyms,
    pastSessions,
    requests,
    reviews,
    services,
    settings,
    today,
} from '@/routes/trainer';

type TrainerSidebarProps = {
    /** The page open now (`Page.layout = { section }`). */
    section?: TrainerSection;
    /** Requests waiting: the number on "Richieste". */
    pendingCount: number;
    /** Conversations not read: the number on "Inbox". */
    unreadChats: number;
    userName: string;
    avatar?: string | null;
};

/** Which place of the menu a page lights up ("today" → Oggi…). */
const mainOf: Partial<Record<TrainerSection, TrainerNavSection>> = {
    today: 'home',
    calendar: 'calendar',
    clients: 'clients',
    messages: 'inbox',
};

/**
 * The side menu of the trainer area on tablets and desktop: Oggi,
 * Calendario, Clienti and Inbox; then the pages of the work (Richieste,
 * Disponibilità, Servizi…); then Impostazioni and help; at the bottom the
 * trainer, which opens "Profilo".
 */
export default function TrainerSidebar({
    section,
    pendingCount,
    unreadChats,
    userName,
    avatar,
}: TrainerSidebarProps) {
    const unreadNotifications = usePage().props.auth?.unreadNotifications ?? 0;
    const features = useFeatures();
    const inbox = unreadChats + unreadNotifications;

    const groups: SidebarGroup[] = [
        trainerNavItems().map((item) => ({
            key: item.section,
            title: item.title,
            icon: item.icon,
            href: item.href,
            active: section !== undefined && mainOf[section] === item.section,
            count: item.section === 'inbox' ? inbox : undefined,
            ariaLabel:
                item.section === 'inbox'
                    ? inboxLabel(unreadChats, unreadNotifications)
                    : undefined,
        })),
        [
            {
                key: 'requests',
                title: 'Richieste',
                icon: CalendarCheck,
                href: requests.url(),
                active: section === 'requests',
                count: pendingCount,
                ariaLabel:
                    pendingCount > 0
                        ? `Richieste, ${dotLabel('home', pendingCount)}`
                        : undefined,
            },
            {
                key: 'availability',
                title: 'Disponibilità',
                icon: Clock,
                href: availability.url(),
                active: section === 'availability',
            },
            {
                key: 'services',
                title: 'Servizi e prezzi',
                icon: Tag,
                href: services.url(),
                active: section === 'services',
            },
            {
                key: 'reviews',
                title: 'Recensioni',
                icon: Star,
                href: reviews.url(),
                active: section === 'reviews',
            },
            {
                key: 'past-sessions',
                title: 'Sedute passate',
                icon: History,
                href: pastSessions.url(),
                active: section === 'past-sessions',
            },
            ...(features.events
                ? [
                      {
                          key: 'events',
                          title: 'Eventi',
                          icon: Ticket,
                          href: events.url(),
                          active: section === 'events',
                      },
                  ]
                : []),
            ...(features.gyms
                ? [
                      {
                          key: 'gyms',
                          title: 'Palestre',
                          icon: Building2,
                          href: gyms.url(),
                          active: section === 'gyms',
                      },
                  ]
                : []),
        ],
        [
            {
                key: 'settings',
                title: 'Impostazioni',
                icon: Settings,
                href: settings.url(),
                active: section === 'settings',
            },
            {
                key: 'help',
                title: 'Centro assistenza',
                icon: LifeBuoy,
                href: contactPage.url(),
            },
        ],
    ];

    return (
        <AreaSidebar
            groups={groups}
            homeHref={today.url()}
            user={{ name: userName, avatar, role: 'Trainer' }}
            profileHref={profileNavItem().href}
            profileActive={section === 'profile-hub' || section === 'profile'}
        />
    );
}

/** "1 richiesta da confermare", "2 conversazioni da leggere". */
export function dotLabel(section: TrainerNavSection, count: number): string {
    if (section === 'home') {
        return count === 1
            ? '1 richiesta da confermare'
            : `${count} richieste da confermare`;
    }

    return count === 1
        ? '1 conversazione da leggere'
        : `${count} conversazioni da leggere`;
}
