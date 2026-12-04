import { Form, usePage } from '@inertiajs/react';
import { Search } from 'lucide-react';
import type { ReactNode } from 'react';
import type { AdminSection } from '@/components/layout/admin-nav';
import {
    AdminMobileNav,
    AdminSidebar,
    adminSectionGroup,
    adminSectionTitle,
} from '@/components/layout/admin-nav';
import { users } from '@/routes/admin';
import type { AdminAreaData } from '@/types';

type AdminLayoutProps = {
    children: ReactNode;
    /** Set from the page: `Page.layout = { section: 'messages' }`. */
    section?: AdminSection;
    /** Menu badges: default to the `adminArea` prop every admin page receives. */
    verificationCount?: number;
};

/** Admin panel (desktop only in the design): side menu, title bar, page. */
export default function AdminLayout({
    children,
    section,
    verificationCount,
}: AdminLayoutProps) {
    const { auth, adminArea, search } = usePage<{
        adminArea?: AdminAreaData;
        /** The text of the search box, on the pages it filters. */
        search?: string | number | null;
    }>().props;
    const area: AdminAreaData = {
        verificationCount:
            verificationCount ?? adminArea?.verificationCount ?? 0,
        gymVerificationCount: adminArea?.gymVerificationCount ?? 0,
        unreadMessages: adminArea?.unreadMessages ?? 0,
        openProblems: adminArea?.openProblems ?? 0,
        openReports: adminArea?.openReports ?? 0,
        role: adminArea?.role ?? null,
        roleLabel: adminArea?.roleLabel ?? null,
        permissions: adminArea?.permissions ?? [],
    };
    // The box searches users and bookings: not for who can't see them.
    const canSearch = area.permissions.includes('users.view');
    const title = adminSectionTitle(section);
    const group = adminSectionGroup(section);

    return (
        <div className="flex min-h-screen bg-secondary">
            <AdminSidebar
                current={section}
                area={area}
                userName={auth?.user?.name ?? ''}
            />

            <div className="flex min-w-0 flex-1 flex-col">
                <AdminMobileNav current={section} area={area} />

                <header className="flex h-16 items-center gap-4 border-b bg-background px-4 lg:px-8">
                    <div className="flex min-w-0 flex-col">
                        {group && (
                            <span className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                                {group}
                            </span>
                        )}
                        <h1 className="truncate text-lg leading-6 font-semibold tracking-tight">
                            {title}
                        </h1>
                    </div>
                    {/* Users by name or email; "#1048" opens that booking (AdminUsersController). */}
                    {canSearch && (
                        <Form
                            action={users()}
                            options={{ preserveState: false }}
                            className="ml-auto hidden md:flex"
                        >
                            <label className="flex h-9 w-90 items-center gap-2 rounded-lg border bg-secondary/60 px-3 focus-within:border-foreground/40 focus-within:bg-background">
                                <Search
                                    aria-hidden="true"
                                    className="size-4 text-muted-foreground"
                                />
                                <span className="sr-only">Cerca</span>
                                <input
                                    type="search"
                                    name="cerca"
                                    defaultValue={
                                        typeof search === 'number'
                                            ? `#${search}`
                                            : (search ?? '')
                                    }
                                    placeholder="Cerca utenti, trainer, prenotazioni (#1048)…"
                                    className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground md:text-sm"
                                />
                            </label>
                        </Form>
                    )}
                </header>

                <main className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col gap-6 px-4 pt-6 pb-16 lg:px-8">
                    {children}
                </main>
            </div>
        </div>
    );
}
