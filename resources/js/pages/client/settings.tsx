import { Head } from '@inertiajs/react';
import {
    Bell,
    LockKeyhole,
    Mail,
    ShieldCheck,
    Trash2,
    UserRound,
} from 'lucide-react';
import AccessSection from '@/components/account/access-section';
import DeleteAccountSection from '@/components/account/delete-account-section';
import NotificationsSection from '@/components/account/notifications-section';
import PersonalDataSection from '@/components/account/personal-data-section';
import { BareSettingsSection } from '@/components/account/settings-section';
import { DangerRow, PrivacyPage } from '@/components/account/settings-rows';
import {
    SettingsShell,
    useSettingsView,
} from '@/components/account/settings-views';
import { AreaRow, AreaRowGroup } from '@/components/mp/area-bits';
import { AreaLook } from '@/components/onboarding/dark-fields';
import { profile } from '@/routes/client';
import type { AccountSettings } from '@/types';

type SettingsProps = {
    account: AccountSettings;
    pendingBookingTrainers: string[];
};

/** The pages of "Impostazioni", opened with "#dati", "#notifiche"… */
const VIEWS = {
    dati: 'Dati personali',
    email: 'Email',
    password: 'Password',
    notifiche: 'Notifiche',
    privacy: 'Privacy e dati',
    elimina: 'Elimina account',
} as const;

type View = keyof typeof VIEWS;

/**
 * "Impostazioni" of the client: the list ACCOUNT, PREFERENZE, ALTRO and
 * "Elimina account"; each row opens its page, kept in the address
 * ("#notifiche"): next to the list on wide screens, in its place with
 * "‹ Impostazioni" on phones (the back button of the phone goes back to the list).
 */
export default function Settings({
    account,
    pendingBookingTrainers,
}: SettingsProps) {
    const { view, open, wide } = useSettingsView<View>(
        Object.keys(VIEWS) as View[],
        // Older links: "#accesso" was email and password together.
        { accesso: 'password' },
    );

    const activeNotifications =
        account.notifications.push.filter((item) => item.enabled).length +
        (account.notifications.reminders ? 1 : 0);

    /** The props of a row that opens a page. */
    const row = (key: View) => ({
        onClick: () => open(key),
        active: wide && view === key,
    });

    const list = (
        <>
            <AreaRowGroup title="Account">
                <AreaRow
                    title="Dati personali"
                    icon={UserRound}
                    value={`${account.firstName} ${account.lastName}`.trim()}
                    {...row('dati')}
                />
                <AreaRow
                    title="Email"
                    icon={Mail}
                    value={account.pendingEmail ? 'Da confermare' : undefined}
                    {...row('email')}
                />
                <AreaRow
                    title="Password"
                    icon={LockKeyhole}
                    {...row('password')}
                />
            </AreaRowGroup>

            <AreaRowGroup title="Preferenze">
                <AreaRow
                    title="Notifiche"
                    icon={Bell}
                    value={
                        activeNotifications === 1
                            ? '1 attiva'
                            : `${activeNotifications} attive`
                    }
                    {...row('notifiche')}
                />
            </AreaRowGroup>

            <AreaRowGroup title="Altro">
                <AreaRow
                    title="Privacy e dati"
                    icon={ShieldCheck}
                    {...row('privacy')}
                />
            </AreaRowGroup>

            <DangerRow
                title="Elimina account"
                icon={Trash2}
                {...row('elimina')}
            />
        </>
    );

    return (
        <>
            <Head
                title={
                    view === null
                        ? 'Impostazioni'
                        : `${VIEWS[view]} · Impostazioni`
                }
            />
            {/* Drawn like the settings of the trainer. */}
            <AreaLook>
                <SettingsShell
                    wide={wide}
                    backHref={profile()}
                    list={list}
                    title={view === null ? null : VIEWS[view]}
                    onBack={() => open(null)}
                >
                    <BareSettingsSection.Provider value>
                        {view === 'dati' && (
                            <PersonalDataSection
                                firstName={account.firstName}
                                lastName={account.lastName}
                                phone={account.phone}
                            />
                        )}
                        {(view === 'email' || view === 'password') && (
                            <AccessSection
                                part={view}
                                email={account.email}
                                pendingEmail={account.pendingEmail}
                                hasPassword={account.hasPassword}
                                passwordChangedAt={account.passwordChangedAt}
                                providers={account.providers}
                            />
                        )}
                        {view === 'notifiche' && (
                            <NotificationsSection
                                role="client"
                                reminders={account.notifications.reminders}
                                push={account.notifications.push}
                            />
                        )}
                        {view === 'privacy' && <PrivacyPage />}
                        {view === 'elimina' && (
                            <DeleteAccountSection
                                description="Perderai tutti i tuoi dati. Hai 30 giorni per ripensarci."
                                hasPassword={account.hasPassword}
                                pendingBookingTrainers={pendingBookingTrainers}
                            />
                        )}
                    </BareSettingsSection.Provider>
                </SettingsShell>
            </AreaLook>
        </>
    );
}

Settings.layout = { section: 'settings' };
