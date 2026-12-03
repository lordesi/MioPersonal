import { usePage } from '@inertiajs/react';
import type { ReactNode } from 'react';
import ClientSidebar from '@/components/layout/client/client-sidebar';
import ClientTabBar from '@/components/layout/client/client-tab-bar';
import GuestTabBar from '@/components/layout/guest-tab-bar';
import PublicFooter from '@/components/layout/public-footer';
import PublicHeader from '@/components/layout/public-header';
import TrainerSidebar from '@/components/layout/trainer/trainer-sidebar';
import TrainerTabBar from '@/components/layout/trainer/trainer-tab-bar';
import DarkHeader from '@/components/mp/dark-header';
import { isExplorePage } from '@/lib/explore-pages';

/**
 * The pages of the new dark design (.theme-dark in app.css). The header lies
 * on top of the page (on the photo of the home and of the trainer profile):
 * each page leaves the room for it.
 */
const DARK_PAGES = [
    'public/home',
    'public/search',
    'public/gym-search',
    'public/course-search',
    'public/profile',
    'public/events',
    'public/news',
    'public/how-it-works',
    'public/contacts',
    'public/privacy',
    'public/cookies',
    'public/terms',
    'public/gym',
    'public/event',
    'public/invite',
    'public/not-found',
    'public/error',
];

type PublicLayoutProps = {
    children: ReactNode;
    /** For pages with their own mobile header, like the trainer profile. */
    hideHeaderOnMobile?: boolean;
};

/** Pages anyone can see: home, searches, profiles, legal pages. */
export default function PublicLayout({
    children,
    hideHeaderOnMobile = false,
}: PublicLayoutProps) {
    const page = usePage();
    const tabs = exploreTabs(page.component, page.props);
    const showTabs = tabs !== null;
    const sidebar = searchSidebar(page.component, page.props);

    if (DARK_PAGES.includes(page.component)) {
        return (
            <div className="theme-dark relative flex min-h-screen">
                {sidebar && (
                    // The trainer's menu is fixed to the window: this keeps its room too.
                    <div className="hidden w-25 shrink-0 pt-4 pl-4 md:block">
                        {sidebar}
                    </div>
                )}
                <div className="relative flex min-w-0 flex-1 flex-col">
                    <DarkHeader
                        className={
                            hideHeaderOnMobile ? 'hidden md:block' : undefined
                        }
                    />
                    <main className="flex flex-1 flex-col">{children}</main>
                    <PublicFooter
                        variant="dark"
                        className={showTabs ? 'max-md:pb-28' : undefined}
                    />
                </div>
                {tabs}
            </div>
        );
    }

    return (
        <div className="flex min-h-screen flex-col bg-background">
            <PublicHeader
                className={hideHeaderOnMobile ? 'hidden md:block' : undefined}
            />
            <main className="flex flex-1 flex-col">{children}</main>
            <PublicFooter className={showTabs ? 'max-md:pb-28' : undefined} />
            {tabs}
        </div>
    );
}

/**
 * Desktop, on the searches: the side menu of the client's or the trainer's
 * area stays on the left, as the tab bar does on phones. Not on the home.
 */
function searchSidebar(
    component: string,
    props: ReturnType<typeof usePage>['props'],
): ReactNode | null {
    if (!isExplorePage(component) || component === 'public/home') {
        return null;
    }

    const user = props.auth?.user;

    if (user?.role === 'client') {
        return (
            <ClientSidebar
                current="search"
                unreadChats={props.clientArea?.unreadChats ?? 0}
                userName={user.name}
                avatar={user.avatar}
            />
        );
    }

    if (user?.role === 'trainer') {
        return (
            <TrainerSidebar
                current={null}
                pendingCount={props.trainerTabs?.pendingCount ?? 0}
                unreadChats={props.trainerTabs?.unreadChats ?? 0}
                userName={user.name}
                avatar={user.avatar}
            />
        );
    }

    return null;
}

/**
 * Phones, on the home and the searches: the bar of who is looking. The
 * guest's (Cerca, Preferiti, Accedi), the client's or the trainer's, so the
 * way back to the area is one tap away. The pages leave the room (pb-28).
 */
function exploreTabs(
    component: string,
    props: ReturnType<typeof usePage>['props'],
): ReactNode | null {
    if (!isExplorePage(component)) {
        return null;
    }

    const user = props.auth?.user;
    const role = user?.role;
    const onSearch = component !== 'public/home';

    if (!user) {
        return (
            <GuestTabBar
                current={onSearch ? 'search' : null}
                className="md:hidden"
            />
        );
    }

    if (role === 'client') {
        return (
            <ClientTabBar
                current={onSearch ? 'search' : null}
                className="md:hidden"
            />
        );
    }

    if (role === 'trainer') {
        return (
            <TrainerTabBar
                current={null}
                pendingCount={props.trainerTabs?.pendingCount ?? 0}
                unreadChats={props.trainerTabs?.unreadChats ?? 0}
                className="md:hidden"
            />
        );
    }

    return null;
}
