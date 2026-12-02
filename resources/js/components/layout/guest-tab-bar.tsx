import { Heart, Search, UserRound } from 'lucide-react';
import AreaTabBar from '@/components/mp/area-tab-bar';
import { searchUrl } from '@/lib/search';
import { login } from '@/routes';

type GuestTabBarProps = {
    current: 'search' | null;
    /** `md:hidden`: phones only. */
    className?: string;
};

/**
 * The tab bar of who hasn't signed in, on the home and the searches (phones):
 * Cerca, Preferiti and Accedi. The favourites are kept in the account, so
 * "Preferiti" asks to sign in too; after it, everyone lands in their area.
 */
export default function GuestTabBar({ current, className }: GuestTabBarProps) {
    return (
        <AreaTabBar
            current={current}
            className={className}
            tabs={[
                {
                    key: 'search',
                    label: 'Cerca',
                    icon: Search,
                    href: searchUrl(),
                },
                {
                    key: 'favorites',
                    label: 'Preferiti',
                    icon: Heart,
                    href: login.url(),
                    ariaLabel: 'Preferiti, accedi per vederli',
                },
                {
                    key: 'login',
                    label: 'Accedi',
                    icon: UserRound,
                    href: login.url(),
                },
            ]}
        />
    );
}
