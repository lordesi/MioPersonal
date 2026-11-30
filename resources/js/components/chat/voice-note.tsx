import { LoaderCircle, Pause, Play } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { formatDuration } from '@/lib/chat';
import { cn } from '@/lib/utils';

type VoiceNoteProps = {
    src: string;
    /** Seconds, as recorded: WebM files often don't say it themselves. */
    duration: number | null;
    mine: boolean;
};

/** One voice message plays at a time: starting another pauses this. */
let playing: HTMLAudioElement | null = null;

/**
 * A voice message in the bubble: play/pause, the bar to move through it and
 * the time (what is left while playing, the length otherwise). The file is
 * downloaded only when played.
 */
export default function VoiceNote({ src, duration, mine }: VoiceNoteProps) {
    const audio = useRef<HTMLAudioElement>(null);
    const [isPlaying, setIsPlaying] = useState(false);
    const [loading, setLoading] = useState(false);
    const [current, setCurrent] = useState(0);
    const [length, setLength] = useState(duration ?? 0);

    useEffect(
        () => () => {
            if (playing === audio.current) {
                playing = null;
            }
        },
        [],
    );

    const toggle = async () => {
        const element = audio.current;

        if (element === null) {
            return;
        }

        if (!element.paused) {
            element.pause();

            return;
        }

        if (playing && playing !== element) {
            playing.pause();
        }

        playing = element;
        setLoading(true);

        try {
            await element.play();
        } catch {
            setIsPlaying(false);
        } finally {
            setLoading(false);
        }
    };

    const seek = (value: number) => {
        const element = audio.current;

        if (element === null || length === 0) {
            return;
        }

        element.currentTime = value;
        setCurrent(value);
    };

    const progress = length > 0 ? Math.min(1, current / length) : 0;

    return (
        <div className="flex w-60 max-w-full items-center gap-2.5 py-0.5">
            <audio
                ref={audio}
                src={src}
                preload="none"
                onPlay={() => setIsPlaying(true)}
                onPause={() => setIsPlaying(false)}
                onEnded={() => {
                    setIsPlaying(false);
                    setCurrent(0);
                }}
                onTimeUpdate={(event) =>
                    setCurrent(event.currentTarget.currentTime)
                }
                onLoadedMetadata={(event) => {
                    const real = event.currentTarget.duration;

                    // WebM from Chrome says "Infinity": the recorded length stays.
                    if (Number.isFinite(real) && real > 0) {
                        setLength(real);
                    }
                }}
            />
            <button
                type="button"
                onClick={() => void toggle()}
                aria-label={
                    isPlaying ? 'Metti in pausa il vocale' : 'Ascolta il vocale'
                }
                className={cn(
                    'flex size-10 flex-none items-center justify-center rounded-full outline-none focus-visible:ring-[3px] focus-visible:ring-ring',
                    mine
                        ? 'bg-primary-foreground/20 hover:bg-primary-foreground/30'
                        : 'bg-brand text-black hover:bg-brand-hover',
                )}
            >
                {loading ? (
                    <LoaderCircle
                        aria-hidden="true"
                        className="size-4.5 animate-spin"
                    />
                ) : isPlaying ? (
                    <Pause
                        aria-hidden="true"
                        className="size-4.5 fill-current"
                    />
                ) : (
                    <Play
                        aria-hidden="true"
                        className="ml-0.5 size-4.5 fill-current"
                    />
                )}
            </button>
            <div className="flex min-w-0 flex-1 flex-col gap-1">
                <div className="relative flex h-5 items-center">
                    <div
                        aria-hidden="true"
                        className={cn(
                            'h-1 w-full overflow-hidden rounded-full',
                            mine ? 'bg-primary-foreground/25' : 'bg-white/15',
                        )}
                    >
                        <div
                            className={cn(
                                'h-full rounded-full',
                                mine ? 'bg-primary-foreground' : 'bg-brand',
                            )}
                            style={{ width: `${progress * 100}%` }}
                        />
                    </div>
                    <input
                        type="range"
                        min={0}
                        max={length || 1}
                        step={0.1}
                        value={Math.min(current, length || 1)}
                        onChange={(event) => seek(Number(event.target.value))}
                        aria-label="Posizione nel vocale"
                        aria-valuetext={`${formatDuration(current)} di ${formatDuration(length)}`}
                        className="absolute inset-0 w-full cursor-pointer opacity-0"
                    />
                </div>
                <span className="text-xs leading-3.5 tabular-nums opacity-75">
                    {formatDuration(
                        isPlaying || current > 0 ? length - current : length,
                    )}
                </span>
            </div>
        </div>
    );
}
