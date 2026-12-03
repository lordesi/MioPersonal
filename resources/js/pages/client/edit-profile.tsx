import { Head, useForm, usePage } from '@inertiajs/react';
import type { FormEvent } from 'react';
import FormSection from '@/components/client/form-section';
import PreferencesFields, {
    PhotoUpload,
    preferencesFormData,
} from '@/components/client/preferences-fields';
import type {
    BirthYears,
    SavedPreferences,
} from '@/components/client/preferences-fields';
import { AreaLook } from '@/components/onboarding/dark-fields';
import { SaveBar } from '@/components/trainer/profile-pages/profile-page';
import { rememberCities } from '@/lib/municipalities';
import { update } from '@/routes/client/profile';
import type { CatalogOption, CityWithCoordinates } from '@/types';

type EditProfileProps = {
    /** From the catalog. */
    disciplines: CatalogOption[];
    goals: CatalogOption[];
    /** The provincial capitals, for "Usa la mia posizione". */
    cities: CityWithCoordinates[];
    /** The saved city, with its name. */
    chosenCities: CatalogOption[];
    /** Null until the client saves the answers once. */
    preferences: SavedPreferences | null;
    birthYears: BirthYears;
};

/**
 * "Modifica profilo" of the client, drawn like the trainer's one: the big
 * title with a grey line, then the photo and the answers of "Completa il tuo
 * profilo" in sections always open (two columns on wide screens), with grey
 * fields and chips, and "Salva modifiche". The photo is saved as soon as it
 * is chosen; after saving, the page stays open with the toast.
 */
export default function EditProfile({
    disciplines,
    goals,
    cities,
    chosenCities,
    preferences,
    birthYears,
}: EditProfileProps) {
    rememberCities([...cities, ...chosenCities]);
    const { auth } = usePage().props;
    const form = useForm(preferencesFormData(preferences));

    const save = (event: FormEvent) => {
        event.preventDefault();
        form.put(update.url(), {
            preserveScroll: true,
            // The saved answers are the new starting point: "Salva modifiche" turns off.
            onSuccess: () => form.setDefaults(),
        });
    };

    // Only possible if someone changes the page by hand: one line is enough.
    const firstError = Object.values(form.errors)[0];

    let status: string | undefined;

    if (firstError) {
        status = firstError;
    } else if (form.isDirty) {
        status = 'Modifiche non salvate';
    }

    return (
        <>
            <Head title="Modifica profilo" />

            <div className="flex w-full max-w-280 flex-col gap-8 md:pb-8">
                <div className="flex flex-col gap-1.5">
                    <h1 className="text-[34px] leading-[1.08] font-bold tracking-[-0.03em] text-balance md:text-[40px]">
                        Modifica profilo
                    </h1>
                    <p className="text-[15px] leading-5 text-muted-foreground md:text-[17px] md:leading-6">
                        Le tue risposte aiutano a trovarti i trainer giusti.
                    </p>
                </div>

                <form onSubmit={save} className="flex flex-col gap-10">
                    <AreaLook>
                        <PreferencesFields
                            data={form.data}
                            setData={form.setData}
                            disciplines={disciplines}
                            goals={goals}
                            cities={cities}
                            birthYears={birthYears}
                            photo={
                                <FormSection
                                    title="Foto profilo"
                                    note="La vedono i trainer a cui chiedi una seduta."
                                >
                                    <PhotoUpload
                                        name={auth?.user?.name ?? ''}
                                        src={auth?.user?.avatar}
                                    />
                                </FormSection>
                            }
                        />
                    </AreaLook>

                    <SaveBar
                        start
                        status={status}
                        disabled={!form.isDirty}
                        saving={form.processing}
                    />
                </form>
            </div>
        </>
    );
}

EditProfile.layout = { section: 'edit-profile' };
