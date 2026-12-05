import { Head, Link, usePage } from '@inertiajs/react';
import { useEffect } from 'react';
import {
    Award,
    ChevronLeft,
    Heart,
    MapPin,
    Share,
    Star,
    Target,
    Video,
    Zap,
} from 'lucide-react';
import HomeShelf from '@/components/home/home-shelf';
import { courseCard, eventCard } from '@/components/mp/cards';
import ProfileCard from '@/components/mp/profile-card';
import TrainerCard from '@/components/mp/trainer-card';
import ReportDialog from '@/components/shared/report-dialog';
import SocialIcon, { socialLabels } from '@/components/shared/social-icon';
import {
    BookingAside,
    BookingBar,
    DayTimeSection,
    PlacesSection,
    ServicesSection,
} from '@/components/trainer-profile/profile-booking';
import {
    DesktopGallery,
    MobileGallery,
} from '@/components/trainer-profile/profile-gallery';
import {
    CertificationsList,
    ProfileBlock,
    profileTitle,
} from '@/components/trainer-profile/profile-sections';
import ReviewsBlock from '@/components/trainer-profile/reviews-block';
import { useFavorite } from '@/hooks/use-favorite';
import { useShare } from '@/hooks/use-share';
import { useTrainerBooking } from '@/hooks/use-trainer-booking';
import { courseSearchUrl } from '@/lib/course';
import { formatRating } from '@/lib/format';
import { gymSearchUrl } from '@/lib/gym';
import { hoverPrefetch } from '@/lib/prefetch';
import ExploreLinks from '@/components/seo/explore-links';
import type { ExploreGroup } from '@/components/seo/explore-links';
import { searchUrl } from '@/lib/search';
import { cn } from '@/lib/utils';
import { login } from '@/routes';
import { search as eventsSearch } from '@/routes/events';
import type {
    CourseSummary,
    GroupSessionSummary,
    SeoData,
    TrainerProfile,
    TrainerReview,
} from '@/types';

type ProfileProps = {
    trainer: TrainerProfile;
    /** Not approved yet: only its trainer and the team can see it. */
    preview: boolean;
    /** The trainer looking at their own profile: "Segnala" under the reviews. */
    ownProfile: boolean;
    /** Opened from the trainer's invite link: "Marco ti ha invitato". */
    invited: boolean;
    /** Every review, loaded by "Mostra tutte le recensioni". */
    allReviews?: TrainerReview[];
    /** "Corsi che tiene" in the gyms. */
    courses: CourseSummary[];
    /** "Prossimi eventi" the trainer organizes. */
    events: GroupSessionSummary[];
    seo: SeoData;
    /** "Esplora": the indexed searches the trainer is part of; [] for a profile not in the search. */
    explore: ExploreGroup[];
};

/**
 * The public profile of a trainer (designs "V3A" and "V3A · desktop"): the
 * photos with the name, who they are, the services, where they train, the
 * calendar right in the page (the times once a day is chosen),
 * certifications and reviews. The price and "Prenota" stay in the bar at the
 * bottom (phones) or in "La tua seduta" on the right (desktop).
 */
export default function Profile({
    trainer,
    preview,
    ownProfile,
    invited,
    allReviews,
    events,
    courses,
    seo,
    explore,
}: ProfileProps) {
    const { auth } = usePage().props;
    const firstName = trainer.name.split(' ')[0];
    const favorite = useFavorite(trainer.slug, trainer.favorite);
    const share = useShare(trainer.name);
    const booking = useTrainerBooking(trainer);

    // Back from the login with a time: straight to "Giorno e ora".
    useEffect(() => {
        if (booking.restored) {
            document.getElementById('giorno')?.scrollIntoView();
        }
        // Only when the page opens.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const city = trainer.city?.slug ?? null;
    // Back to the trainers of the same city.
    const citySearchHref = searchUrl({}, city);

    // The gallery, or else the profile photo.
    const slides =
        trainer.photos.length > 0
            ? trainer.photos
            : trainer.portraitUrl
              ? [{ caption: trainer.name, url: trainer.portraitUrl }]
              : [];

    const favoriteButton = favorite.canSave
        ? { pressed: favorite.pressed, onChange: favorite.change }
        : null;

    /** Rating, cities or online, experience: on the photo (phones) or under the name. */
    const facts = (className: string) => (
        <div
            className={cn(
                'flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[15px] md:gap-x-4.5 md:text-base',
                className,
            )}
        >
            {trainer.rating !== null && (
                <a
                    href="#recensioni"
                    className="flex items-center gap-1 font-semibold text-foreground md:gap-1.5"
                >
                    <Star
                        aria-hidden="true"
                        className="size-4 fill-brand text-brand md:size-4.5"
                    />
                    {formatRating(trainer.rating)}{' '}
                    <span className="font-normal text-muted-foreground underline">
                        {trainer.reviewCount}{' '}
                        {trainer.reviewCount === 1
                            ? 'recensione'
                            : 'recensioni'}
                    </span>
                </a>
            )}
            {trainer.online !== 'only' && trainer.cities.length > 0 && (
                <span className="flex items-center gap-1 md:gap-1.5">
                    <MapPin aria-hidden="true" className="size-4 md:size-4.5" />
                    {trainer.cities.join(', ')}
                </span>
            )}
            {trainer.online && (
                <span className="flex items-center gap-1 md:gap-1.5">
                    <Video aria-hidden="true" className="size-4 md:size-4.5" />
                    {trainer.online === 'only' ? 'Solo online' : 'Anche online'}
                </span>
            )}
            <span className="flex items-center gap-1 md:gap-1.5">
                <Award aria-hidden="true" className="size-4 md:size-4.5" />
                {trainer.experienceLabel}
            </span>
        </div>
    );

    const socials = (className: string) =>
        trainer.socials.length > 0 && (
            <ul className={cn('-ml-2 flex gap-1', className)}>
                {trainer.socials.map((social) => (
                    <li key={social.provider}>
                        <a
                            href={social.url}
                            target="_blank"
                            rel="noopener noreferrer me"
                            aria-label={`${socialLabels[social.provider]} di ${trainer.name}: @${social.handle} (si apre in una nuova scheda)`}
                            title={`${socialLabels[social.provider]} · @${social.handle}`}
                            className="flex size-9 items-center justify-center rounded-full text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-4.5"
                        >
                            <SocialIcon provider={social.provider} />
                        </a>
                    </li>
                ))}
            </ul>
        );

    // "Postura" can be a discipline and a goal: shown once, as a discipline.
    const goals = trainer.goals.filter(
        (goal) => !trainer.disciplines.includes(goal),
    );
    const lists = [
        { title: 'Discipline', items: trainer.disciplines, Icon: Zap },
        { title: 'Obiettivi', items: goals, Icon: Target },
    ].filter((list) => list.items.length > 0);

    const linkButton =
        'flex h-11 items-center gap-2 rounded-xl px-3.5 text-[15px] font-semibold underline outline-none hover:bg-foreground/6 focus-visible:ring-2 focus-visible:ring-ring';

    return (
        <>
            <Head title={seo.title} />

            <MobileGallery
                name={trainer.name}
                slides={slides}
                backHref={citySearchHref}
                onShare={share}
                favorite={favoriteButton}
                title={
                    <h1 className="min-w-0 text-[34px] leading-10 font-bold tracking-[-0.02em] break-words">
                        {trainer.name}
                    </h1>
                }
                facts={facts('text-[#c4c7cc]')}
            />

            <div className="mx-auto flex w-full max-w-300 flex-col px-4 pt-3 md:px-8 md:pt-26">
                {socials('md:hidden')}

                <div className="mb-2 hidden items-center justify-between gap-4 md:flex">
                    <Link
                        prefetch={hoverPrefetch}
                        href={citySearchHref}
                        className="flex min-h-11 items-center gap-1.5 text-[15px] text-muted-foreground hover:text-foreground"
                    >
                        <ChevronLeft aria-hidden="true" className="size-4" />
                        {trainer.city
                            ? `Trainer a ${trainer.city.name}`
                            : 'Trainer'}
                    </Link>
                    <div className="flex gap-1">
                        <button
                            type="button"
                            onClick={share}
                            className={linkButton}
                        >
                            <Share aria-hidden="true" className="size-4.5" />
                            Condividi
                        </button>
                        {favoriteButton && (
                            <button
                                type="button"
                                aria-pressed={favoriteButton.pressed}
                                onClick={() =>
                                    favoriteButton.onChange(
                                        !favoriteButton.pressed,
                                    )
                                }
                                className={linkButton}
                            >
                                <Heart
                                    aria-hidden="true"
                                    className={cn(
                                        'size-4.5',
                                        favoriteButton.pressed &&
                                            'fill-brand text-brand',
                                    )}
                                />
                                {favoriteButton.pressed ? 'Salvato' : 'Salva'}
                            </button>
                        )}
                    </div>
                </div>

                <section
                    aria-label="Presentazione"
                    className="mt-2 hidden grid-cols-[minmax(0,5fr)_minmax(0,7fr)] items-center gap-10 md:grid"
                >
                    <div className="flex flex-col gap-4.5">
                        {/* The <h1> is the phones' one (in the HTML for both): one per page for search engines. */}
                        <p
                            role="heading"
                            aria-level={1}
                            className="text-[56px] leading-15 font-bold tracking-[-0.03em] break-words"
                        >
                            {trainer.name}
                        </p>
                        {facts('text-muted-foreground')}
                        {lists.length > 0 && (
                            <div className="mt-2 grid max-w-115 grid-cols-2 gap-4">
                                {lists.map(({ title, items, Icon }) => (
                                    <div
                                        key={title}
                                        className="flex flex-col gap-3"
                                    >
                                        <span className="text-[13px] font-semibold tracking-[0.6px] text-muted-foreground uppercase">
                                            {title}
                                        </span>
                                        <ul className="flex flex-col gap-2.5">
                                            {items.map((item) => (
                                                <li
                                                    key={item}
                                                    className="flex items-center gap-3 text-[17px] font-semibold"
                                                >
                                                    <span
                                                        aria-hidden="true"
                                                        className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand"
                                                    >
                                                        <Icon className="size-4.5" />
                                                    </span>
                                                    {item}
                                                </li>
                                            ))}
                                        </ul>
                                    </div>
                                ))}
                            </div>
                        )}
                        {socials('')}
                    </div>
                    <DesktopGallery name={trainer.name} slides={slides} />
                </section>

                {invited && !preview && (
                    <p
                        role="status"
                        className="mt-6 rounded-[20px] px-4 py-3.5 text-[15px] shadow-[inset_0_0_0_1px_var(--brand)]"
                    >
                        <strong>
                            {firstName} ti ha invitato su MioPersonal.
                        </strong>{' '}
                        Vedi gli orari liberi e prenoti in pochi secondi.
                    </p>
                )}
                {preview && (
                    <p
                        role="status"
                        className="mt-6 rounded-[20px] px-4 py-3.5 text-[15px] shadow-[inset_0_0_0_1px_var(--field)]"
                    >
                        <strong>Anteprima:</strong> il profilo non è ancora
                        pubblico. Per ora lo vedete solo tu e il nostro team.
                    </p>
                )}

                <div className="mt-8 md:mt-18 md:grid md:grid-cols-[minmax(0,1fr)_360px] md:items-start md:gap-16">
                    <div className="flex min-w-0 flex-col gap-10 md:gap-14">
                        {trainer.bio.length > 0 && (
                            <ProfileBlock
                                id="bio-title"
                                title="Chi sono"
                                titleClassName={profileTitle}
                            >
                                {trainer.bio.map((paragraph) => (
                                    <p
                                        key={paragraph}
                                        // break-words: a very long word wraps instead of going under the prices.
                                        className="max-w-160 text-[17px] leading-6 break-words md:leading-6.5"
                                    >
                                        {paragraph}
                                    </p>
                                ))}
                            </ProfileBlock>
                        )}

                        <ServicesSection
                            services={trainer.services}
                            booking={booking}
                        />

                        <PlacesSection
                            booking={booking}
                            trainerFirstName={firstName}
                        />

                        {trainer.bookingClosed ? (
                            <ProfileBlock
                                id="giorno-title"
                                anchor="giorno"
                                title="Prenotazioni"
                                titleClassName={profileTitle}
                            >
                                <p className="max-w-160 text-[17px] leading-6 text-muted-foreground">
                                    {trainer.bookingClosed === 'all'
                                        ? `Al momento ${firstName} non accetta prenotazioni online.`
                                        : `Al momento ${firstName} non accetta nuovi clienti: possono prenotare solo i suoi clienti.`}
                                </p>
                                {trainer.bookingClosed === 'new' &&
                                    !auth?.user && (
                                        <Link
                                            href={login()}
                                            className="self-start text-[17px] font-semibold text-brand outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                        >
                                            Sei già suo cliente? Accedi
                                        </Link>
                                    )}
                            </ProfileBlock>
                        ) : (
                            <DayTimeSection
                                booking={booking}
                                availability={trainer.availability}
                                waitlistDays={trainer.waitlistDays}
                                trainerFirstName={firstName}
                            />
                        )}

                        {trainer.certifications.length > 0 && (
                            <CertificationsList
                                certifications={trainer.certifications}
                            />
                        )}

                        <ReviewsBlock
                            trainer={trainer}
                            allReviews={allReviews}
                            canReport={ownProfile && !preview}
                        />
                    </div>

                    {!trainer.bookingClosed && (
                        <BookingAside
                            booking={booking}
                            online={trainer.online}
                            notes={[trainer.responseTimeLabel]}
                            trainerFirstName={firstName}
                        />
                    )}
                </div>
            </div>

            {/* Where else to find the trainer: only the rows with something in them. */}
            <HomeShelf
                id="gyms-title"
                title={`Palestre dove allena ${firstName}`}
                link={{ label: 'Vedi tutte', href: gymSearchUrl({}, city) }}
                items={trainer.gyms}
                itemKey={(gym) => gym.slug}
            >
                {(gym) => (
                    <ProfileCard
                        kind="gym"
                        name={gym.name}
                        href={gym.href}
                        image={gym.coverUrl}
                        location={[gym.address, gym.city]
                            .filter(Boolean)
                            .join(', ')}
                        cta="Scopri"
                    />
                )}
            </HomeShelf>
            <HomeShelf
                id="courses-title"
                title={`Corsi che tiene ${firstName}`}
                link={{ label: 'Vedi tutti', href: courseSearchUrl({}, city) }}
                items={courses}
                itemKey={(course) => String(course.id)}
            >
                {(course) => <ProfileCard {...courseCard(course)} />}
            </HomeShelf>
            <HomeShelf
                id="events-title"
                title="Prossimi eventi"
                link={{
                    label: 'Tutti gli eventi',
                    href: eventsSearch.url(city ? { city } : undefined),
                }}
                items={events}
                itemKey={(event) => event.slug}
            >
                {(event) => <ProfileCard {...eventCard(event)} />}
            </HomeShelf>
            <HomeShelf
                id="similar-title"
                title="Trainer simili"
                link={{ label: 'Vedi tutti', href: citySearchHref }}
                items={trainer.similarTrainers}
                itemKey={(item) => item.slug}
            >
                {(item) => <TrainerCard trainer={item} />}
            </HomeShelf>

            <div className="mx-auto w-full max-w-300 px-4 pt-10 pb-8 md:px-8 md:pt-14 md:pb-6">
                <ExploreLinks groups={explore} className="mb-8 md:mb-10" />
                {!preview && (
                    <ReportDialog
                        type="trainer"
                        target={trainer.slug}
                        label="Segnala questo profilo"
                        contentClassName="theme-dark"
                    />
                )}
            </div>

            {!trainer.bookingClosed && <BookingBar booking={booking} />}
        </>
    );
}

Profile.layout = { hideHeaderOnMobile: true };
