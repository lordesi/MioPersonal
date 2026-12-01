import { Link } from '@inertiajs/react';
import { ChevronLeft, Grid2x2, Heart, Share } from 'lucide-react';
import { useRef, useState } from 'react';
import type { ReactNode } from 'react';
import PhotoLightbox from '@/components/trainer-profile/photo-lightbox';
import { useInitials } from '@/hooks/use-initials';
import { hoverPrefetch } from '@/lib/prefetch';
import { cn } from '@/lib/utils';

type Slide = { caption: string; url: string };

type ProfileGalleryProps = {
    name: string;
    slides: Slide[];
    backHref: string;
    onShare: () => void;
    /** The heart: only for guests and clients. */
    favorite: { pressed: boolean; onChange: (pressed: boolean) => void } | null;
    /** On the photo, at the bottom: the name ("1 / 5" next to it). */
    title: ReactNode;
    /** Under the name: rating, place, experience. */
    facts: ReactNode;
};

/** Round button on the photo (back, share, heart). */
const roundButton =
    'flex size-11 items-center justify-center rounded-full bg-card text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring';

/**
 * Phones (design "V3A"): the photos side by side, edge to edge, fading to
 * black at the bottom where the name and the facts sit; a swipe or a tap on
 * the sides changes photo, "1 / 5" next to the name; back, share and the
 * heart on top. A tap in the middle opens the photo full screen. On the
 * iPhone the photo goes up under the clock (viewport-fit=cover,
 * lib/zoom-lock.ts): the buttons stay under it.
 */
export function MobileGallery({
    name,
    slides,
    backHref,
    onShare,
    favorite,
    title,
    facts,
}: ProfileGalleryProps) {
    const getInitials = useInitials();
    const track = useRef<HTMLDivElement>(null);
    const [index, setIndex] = useState(0);
    const [open, setOpen] = useState<number | null>(null);
    const total = slides.length;

    const go = (next: number) => {
        const target = (next + total) % total;
        track.current?.scrollTo({
            left: target * track.current.clientWidth,
            behavior: 'smooth',
        });
    };

    return (
        <section
            aria-label={`Foto di ${name}`}
            className="relative h-[calc(32.5rem+env(safe-area-inset-top))] overflow-hidden bg-background md:hidden"
        >
            {total > 0 ? (
                <div
                    ref={track}
                    onScroll={(event) =>
                        setIndex(
                            Math.round(
                                event.currentTarget.scrollLeft /
                                    event.currentTarget.clientWidth,
                            ),
                        )
                    }
                    className="flex size-full snap-x snap-mandatory [scrollbar-width:none] overflow-x-auto overscroll-x-contain [&::-webkit-scrollbar]:hidden"
                >
                    {slides.map((slide, position) => (
                        <button
                            key={slide.url}
                            type="button"
                            aria-label={`Apri la foto ${position + 1} a schermo intero`}
                            onClick={() => setOpen(position)}
                            className="h-full w-full shrink-0 snap-center outline-none"
                        >
                            <img
                                src={slide.url}
                                alt={slide.caption}
                                loading={position === 0 ? 'eager' : 'lazy'}
                                fetchPriority={
                                    position === 0 ? 'high' : undefined
                                }
                                className="size-full object-cover"
                            />
                        </button>
                    ))}
                </div>
            ) : (
                <span
                    role="img"
                    aria-label={`Foto profilo di ${name}`}
                    className="flex size-full items-center justify-center bg-card pb-24 text-[120px] leading-none font-bold tracking-[-0.045em] text-foreground/15"
                >
                    {getInitials(name)}
                </span>
            )}

            {/* Dark on top (clock, buttons) and black at the bottom (the name). */}
            <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(0,0,0,0.4)_0%,rgba(0,0,0,0.05)_25%,rgba(0,0,0,0.15)_50%,#000_100%)]"
            />

            {total > 1 && (
                <>
                    <button
                        type="button"
                        aria-label="Foto precedente"
                        onClick={() => go(index - 1)}
                        className="absolute top-[calc(4.5rem+env(safe-area-inset-top))] bottom-48 left-0 w-[35%] outline-none"
                    />
                    <button
                        type="button"
                        aria-label="Foto successiva"
                        onClick={() => go(index + 1)}
                        className="absolute top-[calc(4.5rem+env(safe-area-inset-top))] right-0 bottom-48 w-[35%] outline-none"
                    />
                </>
            )}

            <div className="absolute inset-x-4 bottom-5 flex flex-col gap-2.5">
                <div className="flex items-end justify-between gap-3">
                    {title}
                    {total > 1 && (
                        <span
                            aria-live="polite"
                            className="mb-1.75 flex h-6.5 shrink-0 items-center rounded-full bg-black/60 px-2.5 text-[13px] font-semibold tabular-nums"
                        >
                            {index + 1} / {total}
                        </span>
                    )}
                </div>
                {facts}
            </div>

            <div className="absolute inset-x-4 top-[calc(0.75rem+env(safe-area-inset-top))] flex items-center justify-between">
                <Link
                    prefetch={hoverPrefetch}
                    href={backHref}
                    aria-label="Torna ai risultati"
                    className={roundButton}
                >
                    <ChevronLeft aria-hidden="true" className="size-5.5" />
                </Link>
                <div className="flex gap-2">
                    <button
                        type="button"
                        aria-label="Condividi il profilo"
                        onClick={onShare}
                        className={roundButton}
                    >
                        <Share aria-hidden="true" className="size-5" />
                    </button>
                    {favorite && (
                        <button
                            type="button"
                            aria-pressed={favorite.pressed}
                            aria-label={
                                favorite.pressed
                                    ? 'Togli dai preferiti'
                                    : 'Salva nei preferiti'
                            }
                            onClick={() => favorite.onChange(!favorite.pressed)}
                            className={cn(
                                roundButton,
                                favorite.pressed && 'text-brand',
                            )}
                        >
                            <Heart
                                aria-hidden="true"
                                className={cn(
                                    'size-5',
                                    favorite.pressed && 'fill-current',
                                )}
                            />
                        </button>
                    )}
                </div>
            </div>

            <PhotoLightbox
                title={`Foto di ${name}`}
                slides={slides}
                openIndex={open}
                onOpenChange={setOpen}
            />
        </section>
    );
}

/** The thin light edge of the desktop photos. */
const photoEdge =
    'pointer-events-none absolute inset-0 rounded-[inherit] shadow-[inset_0_0_0_1px_rgba(237,238,240,0.08)]';

/**
 * Desktop (design "V3A"): next to the name, the first photo big (fading to
 * black on the left and at the bottom), up to four small ones under it; with
 * more photos the fourth is "+N foto", which opens them full screen.
 */
export function DesktopGallery({
    name,
    slides,
}: Pick<ProfileGalleryProps, 'name' | 'slides'>) {
    const getInitials = useInitials();
    const [open, setOpen] = useState<number | null>(null);

    if (slides.length === 0) {
        return (
            <section
                aria-label={`Foto di ${name}`}
                className="hidden h-110 items-center justify-center rounded-[28px] bg-card text-[160px] leading-none font-bold tracking-[-0.045em] text-foreground/15 md:flex"
            >
                <span role="img" aria-label={`Foto profilo di ${name}`}>
                    {getInitials(name)}
                </span>
            </section>
        );
    }

    const [cover, ...rest] = slides;
    // Four small ones at most: with more, three and "+N foto".
    const thumbs = rest.length > 4 ? rest.slice(0, 3) : rest;
    const more = rest.length - thumbs.length;

    return (
        <section
            aria-label={`Foto di ${name}`}
            className="hidden min-w-0 flex-col gap-2.5 md:flex"
        >
            <button
                type="button"
                aria-label="Apri la foto 1 a schermo intero"
                onClick={() => setOpen(0)}
                className="group/photo relative h-110 overflow-hidden rounded-[28px] bg-card outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
                <img
                    src={cover.url}
                    alt={cover.caption}
                    loading="eager"
                    className="size-full object-cover transition-transform duration-500 group-hover/photo:scale-[1.03]"
                />
                <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,#000_0%,rgba(0,0,0,0.35)_28%,rgba(0,0,0,0.1)_60%,rgba(0,0,0,0.1)_75%),linear-gradient(180deg,rgba(0,0,0,0)_55%,#000_100%)]"
                />
                <span aria-hidden="true" className={photoEdge} />
            </button>
            {thumbs.length > 0 && (
                <div className="grid grid-cols-4 gap-2.5">
                    {thumbs.map((slide, position) => (
                        <button
                            key={slide.url}
                            type="button"
                            aria-label={`Apri la foto ${position + 2} a schermo intero`}
                            onClick={() => setOpen(position + 1)}
                            className="group/photo relative h-24 min-w-0 overflow-hidden rounded-[14px] bg-card outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                            <img
                                src={slide.url}
                                alt={slide.caption}
                                loading="lazy"
                                className="size-full object-cover"
                            />
                            <span
                                aria-hidden="true"
                                className="pointer-events-none absolute inset-0 bg-black/40 transition-colors group-hover/photo:bg-black/10"
                            />
                            <span aria-hidden="true" className={photoEdge} />
                        </button>
                    ))}
                    {more > 0 && (
                        <button
                            type="button"
                            onClick={() => setOpen(thumbs.length + 1)}
                            className="flex h-24 flex-col items-center justify-center gap-1.5 rounded-[14px] bg-card text-[15px] font-semibold outline-none hover:bg-foreground/8 focus-visible:ring-2 focus-visible:ring-ring"
                        >
                            <Grid2x2 aria-hidden="true" className="size-4.5" />+
                            {more} foto
                        </button>
                    )}
                </div>
            )}
            <PhotoLightbox
                title={`Foto di ${name}`}
                slides={slides}
                openIndex={open}
                onOpenChange={setOpen}
            />
        </section>
    );
}
