import { router } from '@inertiajs/react';
import { Mail, Phone } from 'lucide-react';
import { useState } from 'react';
import TrainerProfileSettingsController from '@/actions/App/Http/Controllers/TrainerProfileSettingsController';
import SectionFooter from '@/components/account/section-footer';
import SettingSwitch from '@/components/account/setting-switch';
import SettingsSection from '@/components/account/settings-section';
import FormField from '@/components/auth/form-field';
import { AreaRowGroup } from '@/components/mp/area-bits';
import { Textarea } from '@/components/ui/textarea';
import type { TrainerContacts } from '@/types';

/** The same limit as the server. */
const NOTES_MAX = 300;

type Choices = {
    showPhone: boolean;
    showEmail: boolean;
    arrivalNotes: string;
};

/**
 * What clients receive once a booking is confirmed. Telefono needs the phone
 * of "Dati personali". Saved with "Salva modifiche".
 */
export default function ClientContactsSection({
    phone,
    email,
    arrivalNotes,
    showPhone,
    showEmail,
}: TrainerContacts) {
    const [saved, setSaved] = useState<Choices>({
        showPhone,
        showEmail,
        arrivalNotes,
    });
    const [choices, setChoices] = useState<Choices>(saved);
    const [error, setError] = useState<string | undefined>();
    const [processing, setProcessing] = useState(false);

    const dirty =
        choices.showPhone !== saved.showPhone ||
        choices.showEmail !== saved.showEmail ||
        choices.arrivalNotes !== saved.arrivalNotes;

    const save = () =>
        router.patch(
            TrainerProfileSettingsController.updateContacts.url(),
            {
                show_phone: choices.showPhone,
                show_email: choices.showEmail,
                arrival_notes: choices.arrivalNotes,
            },
            {
                preserveScroll: true,
                preserveState: true,
                onStart: () => setProcessing(true),
                onFinish: () => setProcessing(false),
                onSuccess: () => {
                    setSaved(choices);
                    setError(undefined);
                },
                onError: (errors) => setError(errors.arrival_notes),
            },
        );

    return (
        <SettingsSection
            id="contatti"
            title="Contatti per i clienti"
            icon={Phone}
            description="Li ricevono i clienti quando confermi una seduta."
        >
            <AreaRowGroup title="Condividi">
                <SettingSwitch
                    label="Telefono"
                    description={
                        phone ?? 'Aggiungilo in «Dati personali» per mostrarlo'
                    }
                    icon={Phone}
                    disabled={!phone}
                    checked={phone !== null && choices.showPhone}
                    onCheckedChange={(checked) =>
                        setChoices({ ...choices, showPhone: checked })
                    }
                />
                <SettingSwitch
                    label="Email"
                    description={email}
                    icon={Mail}
                    checked={choices.showEmail}
                    onCheckedChange={(checked) =>
                        setChoices({ ...choices, showEmail: checked })
                    }
                />
            </AreaRowGroup>

            <FormField
                label="Indicazioni per arrivare · facoltativo"
                error={error}
                counter={{
                    length: choices.arrivalNotes.length,
                    max: NOTES_MAX,
                }}
            >
                {({ id, describedBy }) => (
                    <Textarea
                        id={id}
                        rows={3}
                        maxLength={NOTES_MAX}
                        placeholder="Es. Citofono Siligato, secondo piano. Porta asciugamano e scarpe pulite."
                        value={choices.arrivalNotes}
                        onChange={(event) =>
                            setChoices({
                                ...choices,
                                arrivalNotes: event.target.value,
                            })
                        }
                        aria-describedby={describedBy}
                        aria-invalid={!!error}
                        className="rounded-xl px-3.5 py-3 text-[17px] leading-5.5 md:text-[15px]"
                    />
                )}
            </FormField>

            <SectionFooter
                dirty={dirty}
                processing={processing}
                onSave={save}
            />
        </SettingsSection>
    );
}
