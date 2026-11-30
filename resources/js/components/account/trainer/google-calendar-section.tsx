import { router } from '@inertiajs/react';
import { CalendarDays, CalendarX2 } from 'lucide-react';
import { useState } from 'react';
import TrainerGoogleCalendarController from '@/actions/App/Http/Controllers/TrainerGoogleCalendarController';
import SettingSwitch, {
    SettingInfoRow,
} from '@/components/account/setting-switch';
import SettingsSection from '@/components/account/settings-section';
import { areaButtonClassName } from '@/components/mp/area-bits';
import { formatDayShort, formatTime } from '@/lib/format';
import type { TrainerGoogleCalendar } from '@/types';

/**
 * "Collega Google Calendar": the confirmed sessions and the events are
 * written on a calendar "MioPersonal" made on the trainer's Google account.
 * Optional, the other way ("Blocca gli orari occupati"): the times they're
 * busy on their Google calendars can't be booked. Only when, never what.
 */
export default function GoogleCalendarSection({
    connected,
    email,
    error,
    readsBusy,
    busySyncedAt,
}: TrainerGoogleCalendar) {
    const [processing, setProcessing] = useState(false);

    const disconnect = () =>
        router.delete(TrainerGoogleCalendarController.disconnect.url(), {
            preserveScroll: true,
            onStart: () => setProcessing(true),
            onFinish: () => setProcessing(false),
        });

    const toggleBusy = (on: boolean) => {
        if (on) {
            // A normal page change: Google asks the trainer for the permission.
            setProcessing(true);
            window.location.href = TrainerGoogleCalendarController.connect.url({
                query: { occupato: 1 },
            });

            return;
        }

        router.delete(TrainerGoogleCalendarController.disableBusy.url(), {
            preserveScroll: true,
            onStart: () => setProcessing(true),
            onFinish: () => setProcessing(false),
        });
    };

    const busyDescription = !readsBusy
        ? 'Vediamo solo quando sei impegnato, mai cosa fai'
        : busySyncedAt
          ? `Aggiornato ${formatDayShort(busySyncedAt)} alle ${formatTime(busySyncedAt)}`
          : 'Stiamo leggendo i tuoi impegni…';

    return (
        <SettingsSection
            id="calendario"
            title="Google Calendar"
            icon={CalendarDays}
            description="Le sedute confermate compaiono da sole in un calendario «MioPersonal»."
        >
            <div className="flex flex-col">
                <SettingInfoRow
                    icon={CalendarDays}
                    label={connected ? email : 'Non collegato'}
                    value={
                        connected
                            ? error
                                ? `${error} Ricollega il calendario.`
                                : 'Collegato'
                            : 'Collega il tuo account Google'
                    }
                    action={
                        <span className="flex gap-2">
                            {connected && (
                                <button
                                    type="button"
                                    disabled={processing}
                                    onClick={disconnect}
                                    className={areaButtonClassName(
                                        'outline',
                                        'sm',
                                    )}
                                >
                                    Scollega
                                </button>
                            )}
                            {(!connected || error) && (
                                // A normal link, not Inertia: the page goes to Google.
                                <a
                                    href={TrainerGoogleCalendarController.connect.url()}
                                    className={areaButtonClassName(
                                        'primary',
                                        'sm',
                                    )}
                                >
                                    {connected ? 'Ricollega' : 'Collega'}
                                </a>
                            )}
                        </span>
                    }
                />
                {connected && !error && (
                    <SettingSwitch
                        label="Blocca gli orari occupati"
                        description={busyDescription}
                        icon={CalendarX2}
                        checked={readsBusy}
                        onCheckedChange={toggleBusy}
                        disabled={processing}
                    />
                )}
            </div>
        </SettingsSection>
    );
}
