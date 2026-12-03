import { Head } from '@inertiajs/react';
import {
    Bell,
    CalendarDays,
    Eye,
    LockKeyhole,
    Mail,
    MessageCircle,
    Pause,
    Power,
    ShieldCheck,
    Trash2,
    UserRound,
} from 'lucide-react';
import AccessSection from '@/components/account/access-section';
import DeleteAccountSection from '@/components/account/delete-account-section';
import NotificationsSection from '@/components/account/notifications-section';
import PersonalDataSection from '@/components/account/personal-data-section';
import { BareSettingsSection } from '@/components/account/settings-section';
import {
    SettingsShell,
    useSettingsView,
} from '@/components/account/settings-views';
import AutoConfirmSwitch from '@/components/account/trainer/auto-confirm-switch';
import ClientContactsSection from '@/components/account/trainer/client-contacts-section';
import CloseTrainerProfileSection from '@/components/account/trainer/close-trainer-profile-section';
import GoogleCalendarSection from '@/components/account/trainer/google-calendar-section';
import ProfileVisibilitySection, {
    pauseValue,
    ProfilePauseSection,
    visibilityValue,
} from '@/components/account/trainer/profile-visibility-section';
import { AreaRow, AreaRowGroup } from '@/components/mp/area-bits';
import { AreaLook } from '@/components/onboarding/dark-fields';
import { DangerRow, PrivacyPage } from '@/components/account/settings-rows';
import { profile } from '@/routes/trainer';
import type {
    AccountSettings,
    TrainerContacts,
    TrainerGoogleCalendar,
    TrainerVisibility,
} from '@/types';

type TrainerSettingsProps = {
    account: AccountSettings;
    /** Null until the registration is sent: the row is hidden. */
    contacts: TrainerContacts | null;
    /** Null until the registration is sent, or while Google is not set up. */
    googleCalendar: TrainerGoogleCalendar | null;
    visibility: TrainerVisibility | null;
    /** "Conferma automatica"; null until the registration is sent. */
    autoConfirm: boolean | null;
};

const VIEWS = {
    dati: 'Dati personali',
    contatti: 'Contatti per i clienti',
    email: 'Email',
    password: 'Password',
    notifiche: 'Notifiche',
    calendario: 'Google Calendar',
    visibilita: 'Visibilità del profilo',
    pausa: 'Metti in pausa',
    privacy: 'Privacy e dati',
    chiudi: 'Chiudi il profilo da trainer',
    elimina: 'Elimina account',
} as const;

type View = keyof typeof VIEWS;

/**
 * "Impostazioni" of the trainer: ACCOUNT, PREFERENZE, RICHIESTE ("Conferma
 * automatica"), VISIBILITÀ ("Visibilità del profilo", "Metti in pausa"),
 * ALTRO, then "Chiudi il profilo da trainer" and "Elimina account". Each row
 * opens its page ("#notifiche"): next to the list on wide screens, in its
 * place with "‹ Impostazioni" on phones.
 */
export default function TrainerSettings({
    account,
    contacts,
    googleCalendar,
    visibility,
    autoConfirm,
}: TrainerSettingsProps) {
    const { view, open, wide } = useSettingsView<View>(
        Object.keys(VIEWS) as View[],
        // "#accesso" was email and password.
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
                {contacts && (
                    <AreaRow
                        title="Contatti per i clienti"
                        icon={MessageCircle}
                        {...row('contatti')}
                    />
                )}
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
                {googleCalendar && (
                    <AreaRow
                        title="Google Calendar"
                        icon={CalendarDays}
                        value={
                            googleCalendar.connected ? 'Collegato' : undefined
                        }
                        {...row('calendario')}
                    />
                )}
            </AreaRowGroup>

            {autoConfirm !== null && (
                <AreaRowGroup title="Richieste">
                    <AutoConfirmSwitch on={autoConfirm} />
                </AreaRowGroup>
            )}

            {visibility && (
                <AreaRowGroup title="Visibilità">
                    <AreaRow
                        title="Visibilità del profilo"
                        icon={Eye}
                        value={visibilityValue(visibility)}
                        {...row('visibilita')}
                    />
                    <AreaRow
                        title="Metti in pausa"
                        icon={Pause}
                        value={pauseValue(visibility)}
                        {...row('pausa')}
                    />
                </AreaRowGroup>
            )}

            <AreaRowGroup title="Altro">
                <AreaRow
                    title="Privacy e dati"
                    icon={ShieldCheck}
                    {...row('privacy')}
                />
            </AreaRowGroup>

            <div className="flex flex-col">
                <DangerRow
                    title="Chiudi il profilo da trainer"
                    icon={Power}
                    hint="Torni cliente senza perdere l’account"
                    {...row('chiudi')}
                />
                <DangerRow
                    title="Elimina account"
                    icon={Trash2}
                    {...row('elimina')}
                />
            </div>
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
            {/* Drawn like "Servizi e prezzi" and "Modifica profilo". */}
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
                        {view === 'contatti' && contacts && (
                            <ClientContactsSection {...contacts} />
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
                        {view === 'calendario' && googleCalendar && (
                            <GoogleCalendarSection {...googleCalendar} />
                        )}
                        {view === 'notifiche' && (
                            <NotificationsSection
                                role="trainer"
                                reminders={account.notifications.reminders}
                                push={account.notifications.push}
                            />
                        )}
                        {view === 'visibilita' && visibility && (
                            <ProfileVisibilitySection {...visibility} />
                        )}
                        {view === 'pausa' && visibility && (
                            <ProfilePauseSection {...visibility} />
                        )}
                        {view === 'privacy' && <PrivacyPage />}
                        {view === 'chiudi' && (
                            <CloseTrainerProfileSection
                                canPause={visibility !== null}
                            />
                        )}
                        {view === 'elimina' && (
                            <DeleteAccountSection
                                description="Le sedute future vengono annullate subito. Account, profilo, preferiti e recensioni li cancelliamo dopo 30 giorni: fino ad allora puoi ripensarci."
                                hasPassword={account.hasPassword}
                            />
                        )}
                    </BareSettingsSection.Provider>
                </SettingsShell>
            </AreaLook>
        </>
    );
}

TrainerSettings.layout = { section: 'settings' };
