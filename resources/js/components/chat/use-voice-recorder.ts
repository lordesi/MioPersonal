import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { AUDIO_MAX_SECONDS } from '@/lib/chat';

/** A voice message ready to send. */
export type VoiceRecording = { file: File; duration: number };

/**
 * What the browser can record, best first: AAC in MP4 plays everywhere
 * (Safari, recent Chrome); Opus in WebM or Ogg is what the others offer.
 */
const TYPES = [
    'audio/mp4;codecs=mp4a.40.2',
    'audio/mp4',
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
];

/** Shorter than this: a tap by mistake, nothing is sent. */
const MIN_MS = 800;

/** The phone or the computer has a microphone the page can ask for. */
export function canRecordVoice(): boolean {
    return (
        typeof window !== 'undefined' &&
        typeof window.MediaRecorder !== 'undefined' &&
        typeof navigator.mediaDevices?.getUserMedia === 'function'
    );
}

function pickType(): string | undefined {
    return TYPES.find((type) => MediaRecorder.isTypeSupported(type));
}

function extensionOf(type: string): string {
    if (type.includes('webm')) {
        return 'webm';
    }

    return type.includes('ogg') ? 'ogg' : 'm4a';
}

/**
 * The voice messages of the composer: `start` asks for the microphone and
 * records, `finish` gives the file (or null if too short), `cancel` throws
 * it away. At AUDIO_MAX_SECONDS it stops and `onLimit` gets the file. The
 * microphone is released as soon as the recording ends.
 */
export function useVoiceRecorder(onLimit: (recording: VoiceRecording) => void) {
    const [recording, setRecording] = useState(false);
    const [starting, setStarting] = useState(false);
    const [seconds, setSeconds] = useState(0);
    const recorder = useRef<MediaRecorder | null>(null);
    const stream = useRef<MediaStream | null>(null);
    const chunks = useRef<Blob[]>([]);
    const startedAt = useRef(0);
    const timer = useRef<number | null>(null);
    const limit = useRef(onLimit);

    useEffect(() => {
        limit.current = onLimit;
    });

    const release = () => {
        if (timer.current !== null) {
            window.clearInterval(timer.current);
            timer.current = null;
        }

        stream.current?.getTracks().forEach((track) => track.stop());
        stream.current = null;
        recorder.current = null;
        setRecording(false);
        setSeconds(0);
    };

    // Leaving the chat while recording: the microphone goes off.
    useEffect(
        () => () => {
            if (recorder.current?.state === 'recording') {
                recorder.current.onstop = null;
                recorder.current.stop();
            }

            if (timer.current !== null) {
                window.clearInterval(timer.current);
            }

            stream.current?.getTracks().forEach((track) => track.stop());
        },
        [],
    );

    /** Stops and gives the file; null when too short or nothing was recorded. */
    const finish = (): Promise<VoiceRecording | null> =>
        new Promise((resolve) => {
            const current = recorder.current;

            if (current === null || current.state === 'inactive') {
                release();
                resolve(null);

                return;
            }

            const elapsed = Date.now() - startedAt.current;

            current.onstop = () => {
                const type = (current.mimeType || pickType() || 'audio/mp4')
                    .split(';')[0]
                    .trim();
                const blob = new Blob(chunks.current, { type });
                chunks.current = [];
                release();

                if (elapsed < MIN_MS || blob.size === 0) {
                    toast(
                        'Vocale troppo corto: premi il microfono, parla e poi invia.',
                    );
                    resolve(null);

                    return;
                }

                resolve({
                    file: new File([blob], `vocale.${extensionOf(type)}`, {
                        type,
                    }),
                    duration: Math.min(
                        AUDIO_MAX_SECONDS,
                        Math.max(1, Math.round(elapsed / 1000)),
                    ),
                });
            };
            current.stop();
        });

    const cancel = () => {
        const current = recorder.current;

        if (current !== null && current.state !== 'inactive') {
            current.onstop = null;
            current.stop();
        }

        chunks.current = [];
        release();
    };

    const start = async () => {
        if (recording || starting) {
            return;
        }

        setStarting(true);

        try {
            const media = await navigator.mediaDevices.getUserMedia({
                audio: {
                    echoCancellation: true,
                    noiseSuppression: true,
                },
            });
            const type = pickType();
            const next = new MediaRecorder(
                media,
                type ? { mimeType: type, audioBitsPerSecond: 48000 } : {},
            );

            stream.current = media;
            recorder.current = next;
            chunks.current = [];
            next.ondataavailable = (event) => {
                if (event.data.size > 0) {
                    chunks.current.push(event.data);
                }
            };
            next.start(1000);
            startedAt.current = Date.now();
            setSeconds(0);
            setRecording(true);

            timer.current = window.setInterval(() => {
                const elapsed = (Date.now() - startedAt.current) / 1000;
                setSeconds(Math.floor(elapsed));

                if (elapsed >= AUDIO_MAX_SECONDS) {
                    // Once: the recorder takes a moment to give the file.
                    if (timer.current !== null) {
                        window.clearInterval(timer.current);
                        timer.current = null;
                    }

                    void finish().then((done) => {
                        if (done) {
                            limit.current(done);
                        }
                    });
                }
            }, 250);
        } catch (error) {
            release();
            const name = error instanceof DOMException ? error.name : '';

            toast.error(
                name === 'NotAllowedError' || name === 'SecurityError'
                    ? 'Per mandare un vocale consenti l’uso del microfono nelle impostazioni del browser.'
                    : name === 'NotFoundError'
                      ? 'Non troviamo un microfono su questo dispositivo.'
                      : 'Non riusciamo a usare il microfono. Riprova.',
            );
        } finally {
            setStarting(false);
        }
    };

    return { recording, starting, seconds, start, finish, cancel };
}
