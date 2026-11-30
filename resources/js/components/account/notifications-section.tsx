import { router } from '@inertiajs/react';
import { Bell, BellRing, CalendarClock, Download } from 'lucide-react';
import { useState } from 'react';
import AccountSettingsController from '@/actions/App/Http/Controllers/AccountSettingsController';
import SettingSwitch, {
    SettingInfoRow,
} from '@/components/account/setting-switch';
import SettingsSection from '@/components/account/settings-section';
import { AreaRowGroup, areaButtonClassName } from '@/components/mp/area-bits';
import { usePushNotifications } from '@/hooks/use-push-notifications';
import type { PushState } from '@/lib/push';
import { installApp, openAppPrompt, useInstallMethod } from '@/lib/pwa';
import type { PushCategorySetting } from '@/types';

type NotificationsSectionProps = {
    role: 'client' | 'trainer' | 'gym';
    /** "Promemoria prima delle sedute": clients and trainers only. */
    reminders: boolean;
    /** "Cosa ricevere" (App\Enums\PushCategory::forRole). */
    push: PushCategorySetting[];
};

/** The state of the push notifications on this device, in a few words. */
const pushTexts: Record<PushState, string> = {
    on: 'Attive',
    off: 'Spente',
    denied: 'Bloccate dal browser',
    'needs-install': 'Solo dall’app',
    unsupported: 'Non supportate da questo browser',
};

/** What to do, only where there is something to do. */
const pushHints: Partial<Record<PushState, string>> = {
    denied: 'Consenti le notifiche nelle impostazioni del sito del browser.',
    'needs-install':
        'In Safari tocca Condividi → «Aggiungi alla schermata Home», poi aprila e attivale da qui.',
};

/** One switch saved at once; it goes back if the server says no. */
function save(
    data: { reminders: boolean } | { push: Record<string, boolean> },
    undo: () => void,
): void {
    router.patch(AccountSettingsController.updateNotifications.url(), data, {
        preserveScroll: true,
        preserveState: true,
        onError: undo,
    });
}

/**
 * "Notifiche": this device (push and the app), the reminders before the
 * sessions and the kinds of push, saved on the account. Every alert is in
 * the bell of the site anyway.
 */
export default function NotificationsSection({
    role,
    reminders: savedReminders,
    push: savedCategories,
}: NotificationsSectionProps) {
    const [reminders, setReminders] = useState(savedReminders);
    const [categories, setCategories] = useState(() =>
        Object.fromEntries(savedCategories.map((c) => [c.key, c.enabled])),
    );
    const push = usePushNotifications();
    const installMethod = useInstallMethod();

    const saveReminders = (checked: boolean) => {
        setReminders(checked);
        save({ reminders: checked }, () => setReminders(!checked));
    };

    const saveCategory = (key: string, checked: boolean) => {
        const set = (value: boolean) =>
            setCategories((current) => ({ ...current, [key]: value }));
        set(checked);
        save({ push: { [key]: checked } }, () => set(!checked));
    };

    return (
        <SettingsSection id="notifiche" title="Notifiche" icon={Bell}>
            {(push.state !== null || installMethod !== null) && (
                <AreaRowGroup title="Questo dispositivo">
                    {push.state !== null && (
                        <SettingInfoRow
                            icon={BellRing}
                            label="Notifiche push"
                            value={
                                <span role="status">
                                    {push.failed
                                        ? 'Non è andata: riprova tra poco'
                                        : pushTexts[push.state]}
                                </span>
                            }
                            note={pushHints[push.state]}
                            action={
                                <>
                                    {push.state === 'off' && (
                                        <button
                                            type="button"
                                            disabled={push.processing}
                                            onClick={() => void push.enable()}
                                            className={areaButtonClassName(
                                                'primary',
                                                'sm',
                                            )}
                                        >
                                            Attiva
                                        </button>
                                    )}
                                    {push.state === 'on' && (
                                        <button
                                            type="button"
                                            disabled={push.processing}
                                            onClick={() => void push.disable()}
                                            className={areaButtonClassName(
                                                'outline',
                                                'sm',
                                            )}
                                        >
                                            Disattiva
                                        </button>
                                    )}
                                </>
                            }
                        />
                    )}
                    {installMethod !== null && (
                        <SettingInfoRow
                            icon={Download}
                            label="App MioPersonal"
                            value="Sulla schermata Home, come un’app"
                            action={
                                <button
                                    type="button"
                                    onClick={() =>
                                        installMethod === 'prompt'
                                            ? void installApp()
                                            : openAppPrompt()
                                    }
                                    className={areaButtonClassName(
                                        'outline',
                                        'sm',
                                    )}
                                >
                                    Installa
                                </button>
                            }
                        />
                    )}
                </AreaRowGroup>
            )}

            {role !== 'gym' && (
                <AreaRowGroup title="Promemoria">
                    <SettingSwitch
                        icon={CalendarClock}
                        label="Prima delle sedute"
                        description={
                            role === 'trainer'
                                ? 'La sera prima, le sedute del giorno dopo'
                                : '2 ore prima della seduta'
                        }
                        checked={reminders}
                        onCheckedChange={saveReminders}
                    />
                </AreaRowGroup>
            )}

            {savedCategories.length > 0 && (
                <div className="flex flex-col gap-2">
                    <AreaRowGroup title="Cosa ricevere">
                        {savedCategories.map((category) => (
                            <SettingSwitch
                                key={category.key}
                                label={category.label}
                                description={category.description}
                                checked={categories[category.key] ?? true}
                                onCheckedChange={(checked) =>
                                    saveCategory(category.key, checked)
                                }
                            />
                        ))}
                    </AreaRowGroup>
                    <p className="text-[13px] leading-4.5 text-muted-foreground">
                        Gli avvisi spenti restano nella campanella del sito.
                    </p>
                </div>
            )}
        </SettingsSection>
    );
}
