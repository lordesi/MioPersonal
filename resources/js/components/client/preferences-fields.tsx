import { router } from '@inertiajs/react';
import {
    CalendarDays,
    Check,
    Clock,
    Moon,
    Navigation,
    Sun,
    Sunrise,
    Target,
    Plus,
    Upload,
    User,
    UtensilsCrossed,
    Video,
} from 'lucide-react';
import { useId, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import CompleteProfileController from '@/actions/App/Http/Controllers/CompleteProfileController';
import AboutFields from '@/components/client/about-fields';
import PhotoCropDialog from '@/components/client/photo-crop-dialog';
import { Field, pillClassName } from '@/components/client/profile-field';
import AccordionSection from '@/components/client/accordion-section';
import CityField from '@/components/mp/city-field';
import UserAvatar from '@/components/shared/user-avatar';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { useInitials } from '@/hooks/use-initials';
import { formatPrice } from '@/lib/format';
import { closestCity, currentPosition, PositionError } from '@/lib/geo';
import { groupByCategory } from '@/lib/catalog';
import { useCityLabels } from '@/lib/municipalities';
import { cn } from '@/lib/utils';
import type { CatalogOption, CityWithCoordinates } from '@/types';

type Option = { value: string; label: string; icon: typeof User };

/** The values are the ones of App\Enums\TrainingMode. */
export const trainingModes: Option[] = [
    { value: 'in_person', label: 'In presenza', icon: User },
    { value: 'online', label: 'Online', icon: Video },
    { value: 'both', label: 'Entrambe', icon: Check },
];

/** The values are the ones of App\Enums\PreferredTime. */
export const preferredTimes: Option[] = [
    { value: 'early_morning', label: 'Mattina presto', icon: Sunrise },
    { value: 'morning', label: 'In mattinata', icon: Sun },
    { value: 'lunch', label: 'Pausa pranzo', icon: UtensilsCrossed },
    { value: 'afternoon', label: 'Pomeriggio', icon: Clock },
    { value: 'evening', label: 'Sera', icon: Moon },
    { value: 'weekend', label: 'Weekend', icon: CalendarDays },
];

/** As in ClientPreferencesRequest: from 20 € to 100 € ("Nessun limite"), steps of 5 €. */
export const BUDGET_MIN_CENTS = 2000;
export const BUDGET_MAX_CENTS = 10000;
export const BUDGET_STEP_CENTS = 500;
/** Where the slider starts while no budget is chosen. */
export const BUDGET_START_CENTS = 4500;
/** The scale under the slider. */
export const BUDGET_TICKS_CENTS = [2000, 4000, 6000, 8000, 10000];

/** As in CompleteProfileController::updatePhoto (max:5120). */
const PHOTO_MAX_BYTES = 5 * 1024 * 1024;
const PHOTO_TOO_BIG = 'La foto è troppo pesante: massimo 5 MB.';
/** As in CompleteProfileController::updatePhoto (mimes:jpg,jpeg,png). */
const PHOTO_TYPES = ['image/jpeg', 'image/png'];
const PHOTO_WRONG_TYPE = 'La foto deve essere un’immagine JPG o PNG.';

const LOCATION_ERROR =
    'Non riusciamo a leggere la tua posizione: scegli la città dall’elenco.';
const LOCATION_DENIED =
    'Hai bloccato la posizione: attivala dalle impostazioni del browser o scegli la città dall’elenco.';

export function budgetLabel(cents: number | null): string {
    if (cents === null) {
        return 'Non indicato';
    }

    return cents >= BUDGET_MAX_CENTS
        ? 'Nessun limite'
        : `Fino a ${formatPrice(cents)}`;
}

/** "Anche più di una" until something is chosen, then "2 scelte". */
function countHint(count: number, none: string, one: string, many: string) {
    if (count === 0) {
        return none;
    }

    return `${count} ${count === 1 ? one : many}`;
}

/** The answers saved last time, as sent by CompleteProfileController. */
export type SavedPreferences = {
    city: string | null;
    mode: string | null;
    goal: string | null;
    disciplines: string[];
    times: string[];
    budgetMaxCents: number | null;
    birthYear: number | null;
    sex: string | null;
    fitnessLevel: string | null;
    trainingExperience: string | null;
    activityLevel: string | null;
    sessionsPerWeek: number | null;
    sports: string[];
    trainerNote: string | null;
    bodyDataConsent: boolean;
    heightCm: number | null;
    weightKg: number | null;
};

/** The form data, with the names ClientPreferencesRequest expects. */
export type PreferencesData = {
    city: string | null;
    mode: string | null;
    goal: string | null;
    disciplines: string[];
    times: string[];
    budget_max_cents: number | null;
    birth_year: number | null;
    sex: string | null;
    fitness_level: string | null;
    training_experience: string | null;
    activity_level: string | null;
    sessions_per_week: number | null;
    sports: string[];
    trainer_note: string;
    body_data_consent: boolean;
    height_cm: number | null;
    weight_kg: number | null;
};

/** Starting values of the form: the saved answers, or all empty. */
export function preferencesFormData(
    preferences: SavedPreferences | null,
): PreferencesData {
    return {
        city: preferences?.city ?? null,
        mode: preferences?.mode ?? null,
        goal: preferences?.goal ?? null,
        disciplines: preferences?.disciplines ?? [],
        times: preferences?.times ?? [],
        budget_max_cents: preferences?.budgetMaxCents ?? null,
        birth_year: preferences?.birthYear ?? null,
        sex: preferences?.sex ?? null,
        fitness_level: preferences?.fitnessLevel ?? null,
        training_experience: preferences?.trainingExperience ?? null,
        activity_level: preferences?.activityLevel ?? null,
        sessions_per_week: preferences?.sessionsPerWeek ?? null,
        sports: preferences?.sports ?? [],
        trainer_note: preferences?.trainerNote ?? '',
        body_data_consent: preferences?.bodyDataConsent ?? false,
        height_cm: preferences?.heightCm ?? null,
        weight_kg: preferences?.weightKg ?? null,
    };
}

/** "Anno di nascita": the youngest adult first, sent by CompleteProfileController. */
export type BirthYears = { from: number; to: number };

type PreferencesFieldsProps = {
    data: PreferencesData;
    setData: <K extends keyof PreferencesData>(
        key: K,
        value: PreferencesData[K],
    ) => void;
    /** From the catalog (the disciplines with their category). */
    disciplines: CatalogOption[];
    goals: CatalogOption[];
    /** The provincial capitals, for "Usa la mia posizione". */
    cities: CityWithCoordinates[];
    birthYears: BirthYears;
};

/**
 * The numbered sections of "Completa il tuo profilo" (after the sign-up)
 * and "Modifica profilo" (client area): photo, where and how, goal and
 * disciplines, when and budget, and "Su di te" for the trainers (AboutFields).
 * The page adds its title and buttons.
 */
export default function PreferencesFields({
    data,
    setData,
    disciplines,
    goals,
    cities,
    birthYears,
}: PreferencesFieldsProps) {
    const cityName = useCityLabels(data.city ? [data.city] : []);
    const [locating, setLocating] = useState(false);
    // "Uso la tua posizione" until the city is changed by hand.
    const [located, setLocated] = useState(false);
    const [locationError, setLocationError] = useState<string | null>(null);

    const locate = () => {
        setLocating(true);
        setLocationError(null);

        currentPosition()
            .then((position) => {
                const city = closestCity(cities, position);

                if (city) {
                    setData('city', city.value);
                    setLocated(true);
                } else {
                    setLocationError(LOCATION_ERROR);
                }
            })
            .catch((error: unknown) =>
                setLocationError(
                    error instanceof PositionError && error.problem === 'denied'
                        ? LOCATION_DENIED
                        : LOCATION_ERROR,
                ),
            )
            .finally(() => setLocating(false));
    };

    // Under the titles of the closed sections: what is chosen.
    const whereSummary =
        [
            data.city ? cityName(data.city) : null,
            trainingModes.find((mode) => mode.value === data.mode)?.label,
        ]
            .filter(Boolean)
            .join(' · ') || 'Città e modalità';
    const goalSummary =
        goals.find((goal) => goal.value === data.goal)?.label ??
        'Obiettivo e discipline';
    const whenSummary = [
        data.times.length === 0
            ? 'Qualsiasi momento'
            : data.times.length === 1
              ? (preferredTimes.find((time) => time.value === data.times[0])
                    ?.label ?? '1 fascia')
              : `${data.times.length} fasce`,
        budgetLabel(data.budget_max_cents),
    ].join(' · ');

    let locateLabel = 'Usa la mia posizione attuale';

    if (locating) {
        locateLabel = 'Cerco la tua posizione…';
    } else if (located) {
        locateLabel = 'Uso la tua posizione';
    }

    return (
        <>
            <AccordionSection
                title="Dove e come"
                summary={whereSummary}
                defaultOpen
            >
                <div className="flex flex-col gap-2">
                    <span className="text-sm leading-none font-semibold">
                        In che città ti alleni
                    </span>
                    <div className="flex flex-wrap items-center gap-2.5">
                        <CityField
                            label="In che città ti alleni"
                            placeholder="Scegli la città"
                            value={data.city ?? ''}
                            onChange={(slug) => {
                                setData('city', slug === '' ? null : slug);
                                setLocated(false);
                            }}
                            tone="field"
                            className="flex-[1_1_260px]"
                        />
                        <Button
                            type="button"
                            variant="outline"
                            disabled={locating}
                            onClick={locate}
                            className={cn(
                                'h-12 rounded-xl px-4 font-semibold',
                                located &&
                                    'border-foreground bg-foreground text-background hover:bg-foreground/90 hover:text-background',
                            )}
                        >
                            {located ? (
                                <Check aria-hidden="true" />
                            ) : (
                                <Navigation aria-hidden="true" />
                            )}
                            {locateLabel}
                        </Button>
                    </div>
                    {locationError && (
                        <p
                            role="status"
                            className="text-sm text-muted-foreground"
                        >
                            {locationError}
                        </p>
                    )}
                </div>

                <Field label="Come preferisci allenarti">
                    {(labelId) => (
                        <ToggleGroup
                            type="single"
                            aria-labelledby={labelId}
                            value={data.mode ?? ''}
                            // A second click on the chosen one gives '': it stays chosen.
                            onValueChange={(mode) =>
                                mode !== '' && setData('mode', mode)
                            }
                            className="grid grid-cols-3 gap-1 rounded-[14px] bg-secondary p-1"
                        >
                            {trainingModes.map(
                                ({ value, label, icon: Icon }) => (
                                    <ToggleGroupItem
                                        key={value}
                                        value={value}
                                        // Phones: without the icon "In presenza" stays on one line.
                                        className="h-10.5 rounded-[10px] px-2.5 text-muted-foreground first:rounded-[10px] last:rounded-[10px] hover:bg-transparent hover:text-foreground data-[state=on]:bg-foreground data-[state=on]:font-semibold data-[state=on]:text-background max-sm:[&_svg]:hidden"
                                    >
                                        <Icon aria-hidden="true" />
                                        {label}
                                    </ToggleGroupItem>
                                ),
                            )}
                        </ToggleGroup>
                    )}
                </Field>
            </AccordionSection>

            <AccordionSection title="Cosa cerchi" summary={goalSummary}>
                <Field label="Il tuo obiettivo" hint="Scegline uno">
                    {(labelId) => (
                        <ToggleGroup
                            type="single"
                            aria-labelledby={labelId}
                            value={data.goal ?? ''}
                            onValueChange={(goal) =>
                                goal !== '' && setData('goal', goal)
                            }
                            className="flex-wrap gap-2"
                        >
                            {goals.map((goal) => (
                                <ToggleGroupItem
                                    key={goal.value}
                                    value={goal.value}
                                    className={cn(
                                        pillClassName,
                                        'border-dashed border-muted-foreground/60 data-[state=on]:border-solid',
                                    )}
                                >
                                    {data.goal === goal.value ? (
                                        <Check
                                            aria-hidden="true"
                                            strokeWidth={3}
                                            className="size-3.5"
                                        />
                                    ) : (
                                        <Target
                                            aria-hidden="true"
                                            className="size-3.5"
                                        />
                                    )}
                                    {goal.label}
                                </ToggleGroupItem>
                            ))}
                        </ToggleGroup>
                    )}
                </Field>

                <div aria-hidden="true" className="h-px bg-border" />

                <Field
                    label="Discipline che ti interessano"
                    hint={countHint(
                        data.disciplines.length,
                        'Anche più di una',
                        'scelta',
                        'scelte',
                    )}
                >
                    {(labelId) => (
                        <div className="flex flex-col gap-3">
                            {groupByCategory(disciplines).map((group) => {
                                const inGroup = group.options.map(
                                    (option) => option.value,
                                );

                                return (
                                    <div
                                        key={group.category}
                                        className="flex flex-col gap-2"
                                    >
                                        <span
                                            id={`${labelId}-${inGroup[0]}`}
                                            className="text-[13px] font-semibold text-muted-foreground"
                                        >
                                            {group.category}
                                        </span>
                                        <ToggleGroup
                                            type="multiple"
                                            aria-labelledby={`${labelId} ${labelId}-${inGroup[0]}`}
                                            value={data.disciplines.filter(
                                                (slug) =>
                                                    inGroup.includes(slug),
                                            )}
                                            onValueChange={(chosen) =>
                                                setData('disciplines', [
                                                    ...data.disciplines.filter(
                                                        (slug) =>
                                                            !inGroup.includes(
                                                                slug,
                                                            ),
                                                    ),
                                                    ...chosen,
                                                ])
                                            }
                                            className="flex-wrap gap-2"
                                        >
                                            {group.options.map((discipline) => (
                                                <ToggleGroupItem
                                                    key={discipline.value}
                                                    value={discipline.value}
                                                    className={pillClassName}
                                                >
                                                    {data.disciplines.includes(
                                                        discipline.value,
                                                    ) && (
                                                        <Check
                                                            aria-hidden="true"
                                                            strokeWidth={3}
                                                            className="size-3.5"
                                                        />
                                                    )}
                                                    {discipline.label}
                                                </ToggleGroupItem>
                                            ))}
                                        </ToggleGroup>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </Field>
            </AccordionSection>

            <AccordionSection title="Quando e budget" summary={whenSummary}>
                <Field
                    label="Quando preferisci allenarti"
                    // Nothing until a time is chosen, then "2 scelti".
                    hint={countHint(data.times.length, '', 'scelto', 'scelti')}
                >
                    {(labelId) => (
                        <ToggleGroup
                            type="multiple"
                            aria-labelledby={labelId}
                            value={data.times}
                            onValueChange={(chosen) => setData('times', chosen)}
                            className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,140px),1fr))] gap-2"
                        >
                            {preferredTimes.map(
                                ({ value, label, icon: Icon }) => {
                                    const chosen = data.times.includes(value);

                                    return (
                                        <ToggleGroupItem
                                            key={value}
                                            value={value}
                                            className="h-12 justify-start gap-2.5 rounded-[14px] border bg-card pr-3 pl-3.5 text-foreground first:rounded-[14px] last:rounded-[14px] hover:bg-secondary hover:text-foreground data-[state=on]:border-foreground data-[state=on]:bg-foreground data-[state=on]:text-background data-[state=on]:hover:bg-foreground/90"
                                        >
                                            <Icon aria-hidden="true" />
                                            <span className="flex-1 text-left">
                                                {label}
                                            </span>
                                            <span
                                                aria-hidden="true"
                                                className={cn(
                                                    'flex size-4.5 flex-none items-center justify-center rounded-md',
                                                    chosen
                                                        ? 'bg-background text-foreground'
                                                        : 'border-[1.5px] border-input text-transparent',
                                                )}
                                            >
                                                <Check
                                                    strokeWidth={4}
                                                    className="size-2.5!"
                                                />
                                            </span>
                                        </ToggleGroupItem>
                                    );
                                },
                            )}
                        </ToggleGroup>
                    )}
                </Field>

                <div aria-hidden="true" className="h-px bg-border" />

                <BudgetField
                    value={data.budget_max_cents}
                    onChange={(cents) => setData('budget_max_cents', cents)}
                />
            </AccordionSection>

            <AboutFields
                data={data}
                setData={setData}
                birthYears={birthYears}
            />
        </>
    );
}

/** "Budget per seduta": the big value, the slider and its scale. */
function BudgetField({
    value,
    onChange,
}: {
    value: number | null;
    onChange: (cents: number) => void;
}) {
    const labelId = useId();

    return (
        <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span id={labelId} className="text-sm font-semibold">
                    Budget per seduta
                </span>
                <span className="text-[22px] leading-7 font-bold tracking-[-0.02em] tabular-nums">
                    {budgetLabel(value)}
                </span>
            </div>
            <div className="flex flex-col gap-2 rounded-2xl border bg-secondary/50 px-4 pt-3.5 pb-2.5">
                <Slider
                    min={BUDGET_MIN_CENTS}
                    max={BUDGET_MAX_CENTS}
                    step={BUDGET_STEP_CENTS}
                    value={[value ?? BUDGET_START_CENTS]}
                    onValueChange={([cents]) => onChange(cents)}
                    thumbLabel="Budget per seduta"
                    valueText={budgetLabel(value)}
                    className="py-2"
                />
                <div
                    aria-hidden="true"
                    className="flex justify-between text-xs font-medium text-muted-foreground tabular-nums"
                >
                    {BUDGET_TICKS_CENTS.map((cents) => (
                        <span key={cents}>
                            {formatPrice(cents)}
                            {cents === BUDGET_MAX_CENTS && '+'}
                        </span>
                    ))}
                </div>
            </div>
        </div>
    );
}

/**
 * "Carica una foto": the file input is hidden, the button opens it. The photo
 * is saved right away, then the new auth.user.avatar comes back with the page.
 */
/**
 * Choose, crop and save the profile photo (CompleteProfileController): the
 * file input, "Ritaglia la foto" and the upload; also used by the steps of
 * "Completa il tuo profilo".
 */
export function usePhotoUpload() {
    const inputRef = useRef<HTMLInputElement>(null);
    const [uploading, setUploading] = useState(false);
    const [removing, setRemoving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    // The chosen photo while "Ritaglia la foto" is open.
    const [cropSrc, setCropSrc] = useState<string | null>(null);

    const choose = (event: ChangeEvent<HTMLInputElement>) => {
        const photo = event.target.files?.[0];
        // Lets the same file be chosen again after an error.
        event.target.value = '';

        if (!photo) {
            return;
        }

        // The file input accepts other files too, with "All files".
        if (!PHOTO_TYPES.includes(photo.type)) {
            setError(PHOTO_WRONG_TYPE);

            return;
        }

        // Checked here too: a heavier file would only fail after the upload.
        if (photo.size > PHOTO_MAX_BYTES) {
            setError(PHOTO_TOO_BIG);

            return;
        }

        setError(null);
        setCropSrc(URL.createObjectURL(photo));
    };

    // The address of the file is freed when the dialog closes.
    const closeCrop = () => {
        if (cropSrc) {
            URL.revokeObjectURL(cropSrc);
        }

        setCropSrc(null);
    };

    // Only the square part chosen in "Ritaglia la foto" is uploaded.
    const upload = (photo: File) => {
        closeCrop();
        router.post(
            CompleteProfileController.updatePhoto.url(),
            { photo },
            {
                forceFormData: true,
                preserveScroll: true,
                // Only the photo: the answers being filled in stay as they are.
                preserveState: true,
                onStart: () => setUploading(true),
                onFinish: () => setUploading(false),
                onError: (errors) =>
                    setError(
                        errors.photo ??
                            'Non siamo riusciti a caricare la foto: riprova.',
                    ),
            },
        );
    };

    // Deleted right away, the avatars show the initials again.
    const remove = () => {
        setError(null);
        router.delete(CompleteProfileController.destroyPhoto.url(), {
            preserveScroll: true,
            preserveState: true,
            onStart: () => setRemoving(true),
            onFinish: () => setRemoving(false),
        });
    };

    return {
        inputRef,
        choose,
        cropSrc,
        closeCrop,
        upload,
        remove,
        uploading,
        removing,
        error,
    };
}

export function PhotoUpload({
    name,
    src,
}: {
    name: string;
    src?: string | null;
}) {
    const getInitials = useInitials();
    const errorId = useId();
    const {
        inputRef,
        choose,
        cropSrc,
        closeCrop,
        upload,
        remove,
        uploading,
        removing,
        error,
    } = usePhotoUpload();

    let uploadLabel = 'Carica una foto';

    if (uploading) {
        uploadLabel = 'Caricamento…';
    } else if (src) {
        uploadLabel = 'Cambia foto';
    }

    return (
        <div className="flex items-center gap-4.5">
            <span className="relative size-20 shrink-0">
                {src ? (
                    <UserAvatar
                        name={name}
                        src={src}
                        label="Foto profilo caricata"
                        className="size-20 text-[26px]"
                    />
                ) : (
                    <span
                        aria-hidden="true"
                        className="flex size-20 items-center justify-center rounded-full bg-[#1c1e21] text-[26px] font-bold text-foreground"
                    >
                        {getInitials(name)}
                    </span>
                )}
                <button
                    type="button"
                    disabled={uploading}
                    aria-label={uploadLabel}
                    aria-describedby={error ? errorId : undefined}
                    onClick={() => inputRef.current?.click()}
                    className="absolute -right-0.5 -bottom-0.5 flex size-8.5 items-center justify-center rounded-full bg-brand text-black shadow-[0_0_0_4px_#000] outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
                >
                    {src ? (
                        <Upload aria-hidden="true" className="size-4" />
                    ) : (
                        <Plus aria-hidden="true" className="size-4.5" />
                    )}
                </button>
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <b className="truncate text-[17px] leading-5.5 font-semibold">
                    {name}
                </b>
                {error ? (
                    <span id={errorId} className="text-[13px] text-destructive">
                        {error}
                    </span>
                ) : (
                    <span className="text-[15px] leading-5 text-muted-foreground">
                        {uploading
                            ? 'Caricamento…'
                            : src
                              ? 'Tocca la freccia per cambiarla'
                              : 'Tocca + per aggiungere una foto'}
                    </span>
                )}
                {src && (
                    <button
                        type="button"
                        disabled={removing || uploading}
                        onClick={remove}
                        className="-ml-1 inline-flex min-h-9 items-center self-start px-1 text-sm font-semibold text-[#ff7a7a] outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
                    >
                        Rimuovi la foto
                    </button>
                )}
                <input
                    ref={inputRef}
                    type="file"
                    accept="image/jpeg,image/png"
                    className="sr-only"
                    tabIndex={-1}
                    aria-hidden="true"
                    onChange={choose}
                />
                <PhotoCropDialog
                    src={cropSrc}
                    onCancel={closeCrop}
                    onConfirm={upload}
                />
            </div>
        </div>
    );
}
