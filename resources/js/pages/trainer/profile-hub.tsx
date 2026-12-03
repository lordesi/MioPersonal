import { Head, Link, router, usePage } from '@inertiajs/react';
import {
    Building2,
    CalendarCheck,
    CircleAlert,
    Clock,
    Eye,
    History,
    MessageCircle,
    Pencil,
    Settings,
    Share2,
    Star,
    Tag,
    Ticket,
    User,
} from 'lucide-react';
import { useId, useState } from 'react';
import { toast } from 'sonner';
import {
    AreaRow,
    AreaRowGroup,
    areaButtonClassName,
    areaTitleClassName,
    carbCardClassName,
} from '@/components/mp/area-bits';
import DarkDialog from '@/components/mp/dark-dialog';
import SegmentedControl from '@/components/mp/segmented-control';
import { Initials } from '@/components/trainer/ui/bits';
import { useMobileNavigation } from '@/hooks/use-mobile-navigation';
import { useShare } from '@/hooks/use-share';
import {
    bookableBy,
    bookableByNotes,
    bookableByOptions,
    bookableBySwitches,
} from '@/lib/bookable-by';
import type { BookableBy } from '@/lib/bookable-by';
import { useFeatures } from '@/lib/features';
import { formatUntilDay } from '@/lib/format';
import { cn } from '@/lib/utils';
import { logout } from '@/routes';
import { show as contactPage } from '@/routes/contact';
import { privacy } from '@/routes/legal';
import {
    availability,
    events,
    gyms,
    pastSessions,
    requests,
    reviews,
    services,
    settings,
} from '@/routes/trainer';
import { edit as editProfile } from '@/routes/trainer/profile';
import { update as updateVisibility } from '@/routes/trainer/visibility';
import type { TrainerAreaData } from '@/types';

type Visibility = {
    visibleInSearch: boolean;
    acceptsBookings: boolean;
    acceptsNewClients: boolean;
    pausedUntil: string | null;
    paused: boolean;
};

type ProfileHubProps = {
    me: {
        name: string;
        avatar: string | null;
        publicUrl: string | null;
        /** Null until the profile is in the search: nothing to share yet. */
        shareUrl: string | null;
        /** "Boxe e Functional · Milano". */
        subtitle: string | null;
    };
    /** Null until the registration is sent. */
    visibility: Visibility | null;
    counts: {
        services: number;
        gyms: number;
        reviews: number;
        rating: number | null;
    } | null;
};

/**
 * "Profilo" of the trainer (design "Trainer · Profilo · nuovo"): the photo
 * with the pencil, the name, the disciplines and the city, "Accetto nuove
 * prenotazioni", then ATTIVITÀ, VETRINA, ACCOUNT, AIUTO and "Esci". Desktop:
 * the person on the left, the lists on the right.
 */
export default function ProfileHub({
    me,
    visibility,
    counts,
}: ProfileHubProps) {
    const { trainerArea } = usePage<{ trainerArea?: TrainerAreaData }>().props;
    const features = useFeatures();
    const [askLogout, setAskLogout] = useState(false);
    const cleanup = useMobileNavigation();
    const pending = trainerArea?.pendingCount ?? 0;
    const shareProfile = useShare(me.name, me.shareUrl ?? undefined);

    return (
        <>
            <Head title="Profilo" />

            <h1 className={cn(areaTitleClassName, '-mb-1')}>Profilo</h1>

            <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[380px_minmax(0,1fr)] lg:items-start lg:gap-16">
                <div className="flex min-w-0 flex-col gap-8">
                    <div className="flex items-center gap-4.5">
                        <span className="relative size-22 shrink-0">
                            <Initials
                                name={me.name}
                                src={me.avatar}
                                size={88}
                                className="bg-[#1c1e21] text-foreground"
                            />
                            <Link
                                href={editProfile()}
                                aria-label="Modifica profilo"
                                className="absolute -right-0.5 -bottom-0.5 flex size-8.5 items-center justify-center rounded-full bg-brand text-black shadow-[0_0_0_4px_#000] outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            >
                                <Pencil aria-hidden="true" className="size-4" />
                            </Link>
                        </span>
                        <div className="flex min-w-0 flex-col gap-1">
                            <span className="truncate text-2xl leading-7.5 font-bold tracking-[-0.02em]">
                                {me.name}
                            </span>
                            {me.subtitle && (
                                <span className="text-[15px] leading-5 text-muted-foreground">
                                    {me.subtitle}
                                </span>
                            )}
                        </div>
                    </div>

                    {visibility && <BookableByChoice visibility={visibility} />}
                </div>

                <div className="flex min-w-0 flex-col gap-8">
                    <AreaRowGroup title="Attività">
                        <AreaRow
                            title="Richieste"
                            icon={CalendarCheck}
                            href={requests.url()}
                            value={pending > 0 ? pending : undefined}
                        />
                        <AreaRow
                            title="Servizi e prezzi"
                            icon={Tag}
                            href={services.url()}
                            value={counts?.services || undefined}
                        />
                        <AreaRow
                            title="Disponibilità"
                            icon={Clock}
                            href={availability.url()}
                        />
                        <AreaRow
                            title="Recensioni"
                            icon={Star}
                            href={reviews.url()}
                            value={
                                counts?.rating
                                    ? counts.rating.toLocaleString('it-IT')
                                    : undefined
                            }
                        />
                        <AreaRow
                            title="Sedute passate"
                            icon={History}
                            href={pastSessions.url()}
                        />
                        {features.events && (
                            <AreaRow
                                title="Eventi"
                                icon={Ticket}
                                href={events.url()}
                            />
                        )}
                        {features.gyms && (
                            <AreaRow
                                title="Palestre"
                                icon={Building2}
                                href={gyms.url()}
                                value={counts?.gyms || undefined}
                            />
                        )}
                    </AreaRowGroup>

                    <AreaRowGroup title="Vetrina">
                        {me.publicUrl && (
                            <AreaRow
                                title="Vedi profilo pubblico"
                                icon={Eye}
                                href={me.publicUrl}
                                external
                            />
                        )}
                        {me.shareUrl && (
                            // Phones: the share sheet; desktop: the link copied.
                            <AreaRow
                                title="Condividi profilo"
                                icon={Share2}
                                onClick={() => void shareProfile()}
                            />
                        )}
                    </AreaRowGroup>

                    <AreaRowGroup title="Account">
                        <AreaRow
                            title="Modifica profilo"
                            icon={User}
                            href={editProfile.url()}
                        />
                        <AreaRow
                            title="Impostazioni"
                            icon={Settings}
                            href={settings.url()}
                        />
                    </AreaRowGroup>

                    <AreaRowGroup title="Aiuto">
                        <AreaRow
                            title="Centro assistenza"
                            icon={MessageCircle}
                            href={contactPage.url()}
                            external
                        />
                        <AreaRow
                            title="Privacy e termini"
                            icon={CircleAlert}
                            href={privacy.url()}
                            external
                        />
                    </AreaRowGroup>

                    <div>
                        <button
                            type="button"
                            aria-haspopup="dialog"
                            onClick={() => setAskLogout(true)}
                            className={cn(
                                areaButtonClassName('ghost', 'md'),
                                '-ml-5 text-[#ff7a7a]',
                            )}
                        >
                            Esci
                        </button>
                    </div>
                </div>
            </div>

            <DarkDialog
                open={askLogout}
                onOpenChange={setAskLogout}
                title="Vuoi uscire?"
                description="Potrai rientrare quando vuoi."
            >
                <div className="flex flex-col gap-2.5 md:flex-row-reverse md:justify-start">
                    <Link
                        href={logout()}
                        as="button"
                        onClick={() => {
                            cleanup();
                            router.flushAll();
                        }}
                        className={cn(
                            areaButtonClassName('destructive', 'md'),
                            'w-full md:w-auto',
                        )}
                    >
                        Esci
                    </Link>
                    <button
                        type="button"
                        onClick={() => setAskLogout(false)}
                        className={cn(
                            areaButtonClassName('outline', 'md'),
                            'w-full md:w-auto',
                        )}
                    >
                        Annulla
                    </button>
                </div>
            </DarkDialog>
        </>
    );
}

/**
 * "Chi può prenotarti online": the same choice as Impostazioni › Visibilità
 * (everyone, only my clients, nobody), saved at once.
 */
function BookableByChoice({ visibility }: { visibility: Visibility }) {
    const labelId = useId();
    const [saving, setSaving] = useState(false);
    const who = bookableBy(visibility);
    const note = visibility.pausedUntil
        ? `In pausa fino ${formatUntilDay(visibility.pausedUntil)}`
        : bookableByNotes[who];

    const choose = (choice: BookableBy) => {
        if (saving || choice === who) {
            return;
        }

        const next = bookableBySwitches(choice, visibility);
        router.patch(
            updateVisibility.url(),
            {
                visible_in_search: visibility.visibleInSearch,
                accepts_bookings: next.acceptsBookings,
                accepts_new_clients: next.acceptsNewClients,
            },
            {
                preserveScroll: true,
                only: ['visibility'],
                onStart: () => setSaving(true),
                onFinish: () => setSaving(false),
                onError: () =>
                    toast.error('Non siamo riusciti a salvare. Riprova.'),
            },
        );
    };

    return (
        <div
            role="group"
            aria-labelledby={labelId}
            className={cn(carbCardClassName, 'flex flex-col gap-3 px-4 py-3.5')}
        >
            <span className="flex flex-col gap-0.5">
                <b
                    id={labelId}
                    className="text-[17px] leading-5.5 font-semibold"
                >
                    Chi può prenotarti online
                </b>
                <span className="text-[15px] leading-5 text-muted-foreground">
                    {note}
                </span>
            </span>
            <SegmentedControl<BookableBy>
                label="Chi può prenotarti online"
                tone="fill"
                options={bookableByOptions}
                value={who}
                onValueChange={choose}
            />
        </div>
    );
}

ProfileHub.layout = { section: 'profile-hub' };
