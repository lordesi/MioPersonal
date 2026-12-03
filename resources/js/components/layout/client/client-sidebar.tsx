import { usePage } from '@inertiajs/react';
import { CalendarDays, Heart, LifeBuoy, Settings } from 'lucide-react';
import AreaSidebar from '@/components/layout/area-sidebar';
import type { SidebarGroup } from '@/components/layout/area-sidebar';
import type { ClientSection } from '@/components/layout/client-nav';
import {
    clientNavItems,
    clientNavSection,
    clientProfileNavItem,
    inboxLabel,
} from '@/components/layout/client-nav';
import { settings } from '@/routes/account';
import { bookings, favorites, home } from '@/routes/client';
import { show as contactPage } from '@/routes/contact';

type ClientSidebarProps = {
    /** The page open now (`Page.layout = { section }`). */
    section?: ClientSection;
    /** Conversations not read: the number on "Inbox". */
    unreadChats: number;
    userName: string;
    avatar?: string | null;
};

/**
 * The side menu of the client area on tablets and desktop: Home, Cerca and
 * Inbox; then Prenotazioni and Preferiti; then Impostazioni and help; at the
 * bottom the client, which opens "Profilo".
 */
export default function ClientSidebar({
    section,
    unreadChats,
    userName,
    avatar,
}: ClientSidebarProps) {
    const unreadNotifications = usePage().props.auth?.unreadNotifications ?? 0;
    const current = clientNavSection(section);

    const groups: SidebarGroup[] = [
        clientNavItems().map((item) => ({
            key: item.section,
            title: item.title,
            icon: item.icon,
            href: item.href,
            active: item.section === current,
            count:
                item.section === 'messages'
                    ? unreadChats + unreadNotifications
                    : undefined,
            ariaLabel:
                item.section === 'messages'
                    ? inboxLabel(unreadChats, unreadNotifications)
                    : undefined,
        })),
        [
            {
                key: 'bookings',
                title: 'Prenotazioni',
                icon: CalendarDays,
                href: bookings.url(),
                active: section === 'bookings',
            },
            {
                key: 'favorites',
                title: 'Preferiti',
                icon: Heart,
                href: favorites.url(),
                active: section === 'favorites',
            },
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
            homeHref={home.url()}
            user={{ name: userName, avatar, role: 'Cliente' }}
            profileHref={clientProfileNavItem().href}
            profileActive={section === 'profile' || section === 'edit-profile'}
        />
    );
}
