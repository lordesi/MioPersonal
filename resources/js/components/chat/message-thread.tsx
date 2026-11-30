import { Link } from '@inertiajs/react';
import {
    ArrowDown,
    ArrowLeft,
    Ban,
    Check,
    CheckCheck,
    ChevronDown,
    Download,
    Ellipsis,
    EllipsisVertical,
    FileText,
    ImageOff,
    ImagePlus,
    MessageCircle,
    MicOff,
    Reply,
    Trash2,
} from 'lucide-react';
import type { DragEvent, ReactNode } from 'react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import MessageActions from '@/components/chat/message-actions';
import type { MessageAction } from '@/components/chat/message-actions';
import MessageComposer from '@/components/chat/message-composer';
import type { ComposerHandle } from '@/components/chat/message-composer';
import PhotoViewer from '@/components/chat/photo-viewer';
import ReplyQuote from '@/components/chat/reply-quote';
import { useChatPolling } from '@/components/chat/use-chat-polling';
import {
    SWIPE_REPLY_PX,
    useMessageGestures,
} from '@/components/chat/use-message-gestures';
import VoiceNote from '@/components/chat/voice-note';
import { choiceMenuContentClassName } from '@/components/mp/choice-menu';
import ConfirmDialog from '@/components/shared/confirm-dialog';
import { Initials } from '@/components/trainer/ui/bits';
import { Button } from '@/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
    applyChanges,
    ATTACHMENT_DAYS,
    ChatError,
    clearConversation,
    dayKey,
    deleteMessage,
    daysLeft,
    expiryLabel,
    fetchOlderMessages,
    formatFileSize,
    linkify,
    mergeMessages,
    sameGroup,
} from '@/lib/chat';
import { romeParts } from '@/lib/calendar';
import { formatDateLong, formatDayMonthShort, formatTime } from '@/lib/format';
import { isIos } from '@/lib/pwa';
import { cn } from '@/lib/utils';
import type { ChatMessage, ChatThread } from '@/types';

type MessageThreadProps = {
    thread: ChatThread;
    /** "Indietro" on mobile: the list. */
    backHref: string;
    /** After a message is sent or arrives: the list on the left is refreshed. */
    onActivity: () => void;
};

/** The expiry shows on the bubble when this few days are left. */
const EXPIRY_WARNING_DAYS = 3;

/** A photo in a bubble fits in this box, whole: the bubble as wide as it. */
const PHOTO_MAX_W = 280;
const PHOTO_MAX_H = 320;
const PHOTO_MIN_W = 140;

/** The width a photo shows at, from its size (unknown: the widest). */
function photoWidth(width?: number | null, height?: number | null): number {
    if (!width || !height) {
        return PHOTO_MAX_W;
    }

    return Math.round(
        Math.max(
            PHOTO_MIN_W,
            Math.min(PHOTO_MAX_W, width, (PHOTO_MAX_H * width) / height),
        ),
    );
}

/** A photo or a PDF still there: on iPhone a hold opens the menu of iOS. */
function hasFile(message: ChatMessage): boolean {
    const attachment = message.attachment;

    return (
        !message.unsent &&
        attachment != null &&
        !attachment.expired &&
        ((attachment.kind === 'photo' && Boolean(attachment.src)) ||
            (attachment.kind === 'pdf' && Boolean(attachment.href)))
    );
}

/**
 * The open conversation: the messages in groups, the new ones every few
 * seconds, the photos full screen, and the box to write. Files can be dropped
 * anywhere on it.
 */
export default function MessageThread({
    thread,
    backHref,
    onActivity,
}: MessageThreadProps) {
    const [messages, setMessages] = useState(thread.messages);
    const [hasOlder, setHasOlder] = useState(thread.hasOlder);
    const [loadingOlder, setLoadingOlder] = useState(false);
    const [otherReadAt, setOtherReadAt] = useState(thread.otherReadAt);
    // "Sta scrivendo…", from the poll.
    const [otherTyping, setOtherTyping] = useState(false);
    const [viewing, setViewing] = useState<number | null>(null);
    // As on WhatsApp: the held message and its menu, the answer, the edit.
    const [held, setHeld] = useState<{
        message: ChatMessage;
        rect: DOMRect;
    } | null>(null);
    const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
    const [editing, setEditing] = useState<ChatMessage | null>(null);
    // The message a quote brought to: it flashes.
    const [flashId, setFlashId] = useState<number | null>(null);
    const [clearing, setClearing] = useState(false);
    // Messages arrived while reading further up: the "Nuovi messaggi" button.
    const [unseen, setUnseen] = useState(0);
    const [awayFromBottom, setAwayFromBottom] = useState(false);
    const [dragging, setDragging] = useState(false);
    const dragDepth = useRef(0);
    const scroller = useRef<HTMLDivElement>(null);
    const composer = useRef<ComposerHandle>(null);
    // 'bottom': follow the new messages; a number: keep the place after loading older ones.
    const anchor = useRef<'bottom' | number | null>('bottom');
    const lastId = messages.at(-1)?.id ?? 0;
    const firstName = thread.name.split(' ')[0];
    // On iPhone a photo or a file held opens the menu of iOS (save, share).
    const [ios, setIos] = useState(false);

    useEffect(() => {
        setIos(isIos());
    }, []);

    const nearBottom = () => {
        const element = scroller.current;

        return (
            element === null ||
            element.scrollHeight - element.scrollTop - element.clientHeight <
                120
        );
    };

    const add = (incoming: ChatMessage[], follow: boolean) => {
        const atBottom = nearBottom();
        anchor.current = follow || atBottom ? 'bottom' : null;

        if (!follow && !atBottom) {
            setUnseen((count) => count + incoming.length);
        }

        setMessages((current) => mergeMessages(current, incoming));
        onActivity();
    };

    useChatPolling(
        thread.recordId,
        lastId,
        thread.now ?? null,
        ({
            messages: incoming,
            changed,
            otherReadAt: readAt,
            otherTyping: typing,
        }) => {
            setOtherReadAt(readAt);

            if (changed.length > 0) {
                setMessages((current) => applyChanges(current, changed));
                onActivity();
            }

            if (typing && !otherTyping && nearBottom()) {
                anchor.current = 'bottom';
            }

            setOtherTyping(typing);

            if (incoming.length > 0) {
                add(incoming, false);
            }
        },
    );

    useLayoutEffect(() => {
        const element = scroller.current;

        if (element === null || anchor.current === null) {
            return;
        }

        element.scrollTop =
            anchor.current === 'bottom'
                ? element.scrollHeight
                : element.scrollHeight - anchor.current;
        anchor.current = null;
    }, [messages]);

    const onScroll = () => {
        const bottom = nearBottom();
        setAwayFromBottom(!bottom);

        if (bottom) {
            setUnseen(0);
        }
    };

    const toBottom = () => {
        scroller.current?.scrollTo({
            top: scroller.current.scrollHeight,
            behavior: 'smooth',
        });
        setUnseen(0);
    };

    const loadOlder = async () => {
        const first = messages[0];

        if (first === undefined || loadingOlder) {
            return;
        }

        setLoadingOlder(true);

        try {
            const page = await fetchOlderMessages(thread.recordId, first.id);
            const element = scroller.current;

            anchor.current =
                element === null
                    ? null
                    : element.scrollHeight - element.scrollTop;
            setMessages((current) => mergeMessages(page.messages, current));
            setHasOlder(page.hasOlder);
        } catch {
            toast.error('Non siamo riusciti a caricare i messaggi. Riprova.');
        } finally {
            setLoadingOlder(false);
        }
    };

    const replace = (message: ChatMessage) => {
        setMessages((current) => applyChanges(current, [message]));
        onActivity();
    };

    const startReply = (message: ChatMessage) => {
        setEditing(null);
        setReplyTo(message);
        composer.current?.focus();
    };

    const onAction = async (action: MessageAction, message: ChatMessage) => {
        if (action === 'reply') {
            startReply(message);

            return;
        }

        if (action === 'copy') {
            try {
                await navigator.clipboard.writeText(message.body ?? '');
                toast.success('Messaggio copiato');
            } catch {
                toast.error('Non siamo riusciti a copiare il messaggio.');
            }

            return;
        }

        if (action === 'edit') {
            setReplyTo(null);
            setEditing(message);

            return;
        }

        try {
            if (action === 'delete-all') {
                const updated = await deleteMessage(
                    thread.recordId,
                    message.id,
                    'tutti',
                );

                if (updated) {
                    replace(updated);
                }
            } else {
                await deleteMessage(thread.recordId, message.id, 'me');
                setMessages((current) =>
                    current.filter((item) => item.id !== message.id),
                );
                onActivity();
            }

            if (editing?.id === message.id) {
                setEditing(null);
            }

            if (replyTo?.id === message.id) {
                setReplyTo(null);
            }
        } catch (error) {
            toast.error(
                error instanceof ChatError
                    ? error.message
                    : 'Non siamo riusciti a eliminare il messaggio.',
            );
        }
    };

    // "Elimina chat": empty for me only; the other person still sees it all.
    const clearChat = async () => {
        try {
            await clearConversation(thread.recordId);
            setMessages([]);
            setHasOlder(false);
            setReplyTo(null);
            setEditing(null);
            onActivity();
            toast.success('Chat eliminata');
        } catch {
            toast.error('Non siamo riusciti a eliminare la chat. Riprova.');
        }
    };

    // A tap on a quote: to the message it answers, if it is on the screen.
    const showMessage = (id: number) => {
        const element = document.getElementById(`messaggio-${id}`);

        if (element === null) {
            toast('Il messaggio è più in alto: carica i messaggi precedenti.');

            return;
        }

        element.scrollIntoView({ behavior: 'smooth', block: 'center' });
        setFlashId(id);
        window.setTimeout(() => setFlashId(null), 1400);
    };

    const photos = useMemo(
        () =>
            messages.filter(
                (message) =>
                    message.attachment?.kind === 'photo' &&
                    message.attachment.src,
            ),
        [messages],
    );

    // The last message of mine the other person has seen: "Visto" under it.
    const seenId = useMemo(() => {
        const last = messages.at(-1);

        if (!last?.mine || !last.at || !otherReadAt) {
            return null;
        }

        return new Date(otherReadAt) >= new Date(last.at) ? last.id : null;
    }, [messages, otherReadAt]);

    const hasFiles = (event: DragEvent) =>
        Array.from(event.dataTransfer.types).includes('Files');

    const dragHandlers = {
        onDragEnter: (event: DragEvent) => {
            if (!hasFiles(event)) {
                return;
            }

            event.preventDefault();
            dragDepth.current += 1;
            setDragging(true);
        },
        onDragOver: (event: DragEvent) => {
            if (hasFiles(event)) {
                event.preventDefault();
                event.dataTransfer.dropEffect = 'copy';
            }
        },
        onDragLeave: (event: DragEvent) => {
            if (!hasFiles(event)) {
                return;
            }

            dragDepth.current = Math.max(0, dragDepth.current - 1);

            if (dragDepth.current === 0) {
                setDragging(false);
            }
        },
        onDrop: (event: DragEvent) => {
            if (!hasFiles(event)) {
                return;
            }

            event.preventDefault();
            dragDepth.current = 0;
            setDragging(false);
            composer.current?.addFiles(Array.from(event.dataTransfer.files));
        },
    };

    return (
        <section
            aria-label={`Conversazione con ${thread.name}`}
            className="relative flex min-h-0 flex-1 flex-col"
            {...dragHandlers}
        >
            {/* The glass capsule of the design ("Chat con il trainer · nuovo"). */}
            <header className="flex items-center gap-2 px-4 pt-3 md:px-6 md:pt-4">
                <Link
                    href={backHref}
                    aria-label="Tutta l’Inbox"
                    className="flex size-11 flex-none items-center justify-center rounded-full bg-[rgba(28,30,33,0.78)] text-foreground backdrop-blur-[16px] outline-none hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring md:hidden"
                >
                    <ArrowLeft aria-hidden="true" className="size-5" />
                </Link>
                <Link
                    href={thread.href}
                    className="group flex min-w-0 items-center gap-3 rounded-full bg-[rgba(28,30,33,0.78)] p-1.5 pr-4 backdrop-blur-[16px] outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                    <Initials
                        name={thread.name}
                        src={thread.avatar}
                        size={40}
                    />
                    <span className="flex min-w-0 flex-col">
                        <span className="truncate text-base leading-5 font-bold group-hover:underline">
                            {thread.name}
                        </span>
                        {otherTyping ? (
                            <span className="truncate text-xs font-semibold text-brand">
                                sta scrivendo…
                            </span>
                        ) : (
                            <span className="truncate text-xs text-muted-foreground">
                                {presenceOf(thread.otherLastActiveAt) ??
                                    thread.subtitle}{' '}
                                · Vedi{' '}
                                {thread.subtitle === 'Cliente'
                                    ? 'scheda'
                                    : 'profilo'}
                            </span>
                        )}
                    </span>
                </Link>
                <DropdownMenu>
                    <DropdownMenuTrigger
                        aria-label="Altre azioni"
                        className="ml-auto flex size-11 flex-none items-center justify-center rounded-full bg-[rgba(28,30,33,0.78)] text-foreground backdrop-blur-[16px] outline-none hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring"
                    >
                        <EllipsisVertical
                            aria-hidden="true"
                            className="size-5"
                        />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent
                        align="end"
                        className={cn(
                            'theme-dark',
                            choiceMenuContentClassName,
                            'bg-[#1c1e21]!',
                        )}
                    >
                        <DropdownMenuItem
                            onSelect={() =>
                                window.setTimeout(() => setClearing(true), 0)
                            }
                            className="h-11 justify-between rounded-xl px-3 text-[15px] font-semibold text-destructive focus:text-destructive"
                        >
                            Elimina chat
                            <Trash2
                                aria-hidden="true"
                                className="size-4.5 text-destructive"
                            />
                        </DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>
            </header>

            <ConfirmDialog
                open={clearing}
                onOpenChange={setClearing}
                title="Eliminare la chat?"
                description={`I messaggi spariscono solo per te: ${firstName} continua a vederli. I nuovi messaggi arriveranno qui come sempre.`}
                confirmLabel="Elimina chat"
                cancelLabel="Annulla"
                destructive
                onConfirm={() => void clearChat()}
            />

            <div
                ref={scroller}
                onScroll={onScroll}
                className="flex min-h-0 flex-1 [scrollbar-width:none] flex-col overflow-y-auto px-4 pt-2 pb-5 md:px-6"
            >
                {hasOlder && (
                    <Button
                        type="button"
                        variant="outline"
                        onClick={loadOlder}
                        disabled={loadingOlder}
                        className="my-2 h-9 self-center rounded-full bg-card text-[13px]"
                    >
                        {loadingOlder ? 'Carico…' : 'Messaggi precedenti'}
                    </Button>
                )}

                {messages.length === 0 && (
                    <div className="m-auto flex max-w-80 flex-col items-center gap-3 rounded-[20px] bg-card px-6 py-7 text-center shadow-xs">
                        <span className="flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
                            <MessageCircle
                                aria-hidden="true"
                                className="size-6"
                            />
                        </span>
                        <p className="text-[15px] font-semibold">
                            Scrivi a {firstName}
                        </p>
                        <p className="text-sm text-muted-foreground">
                            I messaggi restano qui, solo tra voi due. Puoi
                            mandare anche foto, schede PDF e vocali: restano
                            disponibili per {ATTACHMENT_DAYS} giorni.
                        </p>
                    </div>
                )}

                {messages.map((message, index) => {
                    const previous = messages[index - 1];
                    const next = messages[index + 1];
                    const showDay =
                        message.at !== null &&
                        (previous?.at == null ||
                            dayKey(previous.at) !== dayKey(message.at));
                    const groupedWithPrevious =
                        !showDay &&
                        previous !== undefined &&
                        sameGroup(previous, message);
                    const lastOfGroup = !sameGroup(message, next);

                    return (
                        <div
                            key={message.id}
                            className={cn(
                                'flex flex-col',
                                groupedWithPrevious ? 'mt-0.5' : 'mt-3',
                            )}
                        >
                            {showDay && message.at && (
                                <span className="sticky top-1 z-10 mt-2.5 mb-2 self-center rounded-full bg-[#1c1e21] px-3 py-1.25 text-xs font-semibold text-muted-foreground">
                                    {dayLabel(message.at)}
                                </span>
                            )}
                            <BubbleRow
                                message={message}
                                nativeHold={ios && hasFile(message)}
                                flash={flashId === message.id}
                                onHold={(rect) => setHeld({ message, rect })}
                                onReply={() => startReply(message)}
                            >
                                <Bubble
                                    message={message}
                                    otherName={firstName}
                                    tail={lastOfGroup}
                                    showTime={lastOfGroup}
                                    onOpenPhoto={() => setViewing(message.id)}
                                    onQuote={showMessage}
                                />
                            </BubbleRow>
                            {message.id === seenId && (
                                <span className="mt-1 flex items-center gap-1 self-end text-[11px] text-muted-foreground">
                                    <CheckCheck
                                        aria-hidden="true"
                                        className="size-3.5 text-primary"
                                    />
                                    Visto
                                </span>
                            )}
                        </div>
                    );
                })}
                {otherTyping && (
                    <div
                        role="status"
                        aria-label={`${firstName} sta scrivendo`}
                        className="mt-2 flex h-9 w-16 items-center justify-center gap-1 self-start rounded-[18px] rounded-bl-md bg-card shadow-sm"
                    >
                        {[0, 150, 300].map((delay) => (
                            <span
                                key={delay}
                                aria-hidden="true"
                                style={{ animationDelay: `${delay}ms` }}
                                className="size-1.5 animate-bounce rounded-full bg-muted-foreground motion-reduce:animate-none"
                            />
                        ))}
                    </div>
                )}
            </div>

            {awayFromBottom && (
                <button
                    type="button"
                    onClick={toBottom}
                    aria-label={
                        unseen > 0
                            ? `${unseen} messaggi nuovi`
                            : 'Vai agli ultimi messaggi'
                    }
                    className="absolute right-4 bottom-24 z-20 flex h-10 items-center gap-1.5 rounded-full border bg-card px-3 text-[13px] font-semibold shadow-md hover:bg-accent"
                >
                    <ArrowDown aria-hidden="true" className="size-4" />
                    {unseen > 0 && (
                        <span className="tabular-nums">
                            {unseen} {unseen === 1 ? 'nuovo' : 'nuovi'}
                        </span>
                    )}
                </button>
            )}

            {dragging && (
                <div className="pointer-events-none absolute inset-2 z-30 flex flex-col items-center justify-center gap-2 rounded-[18px] border-2 border-dashed border-primary bg-card/90 text-center backdrop-blur-sm">
                    <ImagePlus
                        aria-hidden="true"
                        className="size-8 text-primary"
                    />
                    <p className="text-[15px] font-semibold">
                        Rilascia per allegare
                    </p>
                    <p className="text-sm text-muted-foreground">
                        Foto (JPG, PNG) o PDF
                    </p>
                </div>
            )}

            <MessageComposer
                key={thread.recordId}
                ref={composer}
                recordId={thread.recordId}
                name={thread.name}
                onSent={(message) => {
                    setUnseen(0);
                    add([message], true);
                }}
                replyTo={replyTo}
                onCancelReply={() => setReplyTo(null)}
                editing={editing}
                onCancelEdit={() => setEditing(null)}
                onEdited={replace}
            />

            <MessageActions
                target={held}
                onClose={() => setHeld(null)}
                onAction={(action, message) => void onAction(action, message)}
                renderBubble={(message) => (
                    <Bubble
                        message={message}
                        otherName={firstName}
                        tail
                        showTime
                    />
                )}
            />

            <PhotoViewer
                photos={photos}
                openId={viewing}
                onOpenChange={setViewing}
                otherName={thread.name}
            />
        </section>
    );
}

/**
 * A bubble with its gestures: held (or right click) for the menu, swiped
 * right to answer; on desktop also the little arrow in its corner.
 */
function BubbleRow({
    message,
    nativeHold,
    flash,
    onHold,
    onReply,
    children,
}: {
    message: ChatMessage;
    /**
     * iPhone, a photo or a file: a hold opens the menu of iOS (save,
     * share, copy); ours is on the "…" next to the bubble.
     */
    nativeHold: boolean;
    flash: boolean;
    onHold: (rect: DOMRect) => void;
    onReply: () => void;
    children: ReactNode;
}) {
    const { offset, handlers } = useMessageGestures({
        onHold: nativeHold
            ? undefined
            : (element) => onHold(element.getBoundingClientRect()),
        onSwipe: message.unsent ? undefined : onReply,
    });

    return (
        <div
            id={`messaggio-${message.id}`}
            className={cn(
                'group relative flex max-w-[78%] scroll-my-24 flex-col md:max-w-[72%]',
                message.mine ? 'self-end' : 'self-start',
            )}
        >
            {offset > 0 && (
                <Reply
                    aria-hidden="true"
                    className="absolute top-1/2 -left-8 size-5 -translate-y-1/2 text-muted-foreground"
                    style={{
                        opacity: Math.min(1, offset / SWIPE_REPLY_PX),
                    }}
                />
            )}
            <div
                {...handlers}
                style={
                    offset > 0
                        ? { transform: `translateX(${offset}px)` }
                        : undefined
                }
                className={cn(
                    // No text selection nor the menu of iOS on a hold: the
                    // menu is ours, except on a photo or a file on iPhone.
                    'flex touch-pan-y flex-col rounded-[20px] transition-[box-shadow] select-none',
                    nativeHold
                        ? '[-webkit-touch-callout:default]'
                        : '[-webkit-touch-callout:none]',
                    offset === 0 && 'transition-transform',
                    flash &&
                        'ring-2 ring-brand ring-offset-2 ring-offset-background',
                )}
            >
                {children}
            </div>
            <button
                type="button"
                aria-label="Azioni sul messaggio"
                onClick={(event) =>
                    onHold(
                        (
                            event.currentTarget.previousElementSibling ??
                            event.currentTarget
                        ).getBoundingClientRect(),
                    )
                }
                className="absolute top-1.5 right-1.5 hidden size-7 items-center justify-center rounded-full bg-black/45 text-white opacity-0 backdrop-blur-sm transition-opacity outline-none group-hover:opacity-100 focus-visible:opacity-100 md:flex"
            >
                <ChevronDown aria-hidden="true" className="size-4" />
            </button>
            {nativeHold && (
                <button
                    type="button"
                    aria-label="Azioni sul messaggio"
                    onClick={(event) =>
                        onHold(
                            (
                                event.currentTarget.parentElement
                                    ?.firstElementChild ?? event.currentTarget
                            ).getBoundingClientRect(),
                        )
                    }
                    className={cn(
                        'absolute top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-full bg-[#1c1e21] text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring md:hidden',
                        message.mine ? '-left-10' : '-right-10',
                    )}
                >
                    <Ellipsis aria-hidden="true" className="size-4.5" />
                </button>
            )}
        </div>
    );
}

type BubbleProps = {
    message: ChatMessage;
    /** The first name of the other person: the quotes of their messages. */
    otherName: string;
    /** The last of a group: the pointed corner. */
    tail: boolean;
    showTime: boolean;
    /** None in the menu: there the bubble is only a picture. */
    onOpenPhoto?: () => void;
    onQuote?: (id: number) => void;
};

function Bubble({
    message,
    otherName,
    tail,
    showTime,
    onOpenPhoto,
    onQuote,
}: BubbleProps) {
    const attachment = message.attachment;
    const photo =
        attachment?.kind === 'photo' && attachment.src ? attachment : null;
    // A photo alone: the time goes on the photo.
    const photoOnly = photo !== null && !message.body;
    // The bubble as wide as the photo (plus its frame): the text wraps under it.
    const photoPx = photo ? photoWidth(photo.width, photo.height) : null;
    const time = showTime && message.at ? formatTime(message.at) : null;
    const warn =
        attachment?.expiresAt &&
        !attachment.expired &&
        daysLeft(attachment.expiresAt) < EXPIRY_WARNING_DAYS;

    if (message.unsent) {
        return (
            <div
                className={cn(
                    'flex items-center gap-2 rounded-[20px] border border-dashed border-border bg-transparent px-3.5 py-2.5 text-[15px] text-muted-foreground italic',
                    tail &&
                        (message.mine
                            ? 'rounded-br-[6px]'
                            : 'rounded-bl-[6px]'),
                )}
            >
                <Ban aria-hidden="true" className="size-4 flex-none" />
                <span>
                    {message.mine
                        ? 'Hai eliminato questo messaggio'
                        : 'Questo messaggio è stato eliminato'}
                </span>
                {time && (
                    <span className="ml-1 text-[11px] not-italic tabular-nums opacity-70">
                        {time}
                    </span>
                )}
            </div>
        );
    }

    return (
        <div
            className={cn(
                'flex flex-col overflow-hidden rounded-[20px]',
                message.mine
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-[#1c1e21] text-foreground',
                tail &&
                    (message.mine ? 'rounded-br-[6px]' : 'rounded-bl-[6px]'),
                photo ? 'max-w-full p-1' : 'px-3.5 py-2.5',
            )}
            style={photoPx === null ? undefined : { width: photoPx + 8 }}
        >
            {message.replyTo && (
                <ReplyQuote
                    reply={message.replyTo}
                    otherName={otherName}
                    onMine={message.mine}
                    onClick={
                        onQuote && message.replyTo
                            ? () => onQuote(message.replyTo!.id)
                            : undefined
                    }
                    className={photo ? 'mb-1' : '-mx-1 mb-1.5'}
                />
            )}
            {photo && (
                <div className="relative">
                    {/* Not a <button>: on iPhone a hold on the photo opens
                        the menu of iOS (Salva in Foto, Condividi). */}
                    <div
                        role={onOpenPhoto ? 'button' : undefined}
                        tabIndex={onOpenPhoto ? 0 : undefined}
                        onClick={onOpenPhoto}
                        onKeyDown={(event) => {
                            if (
                                onOpenPhoto &&
                                (event.key === 'Enter' || event.key === ' ')
                            ) {
                                event.preventDefault();
                                onOpenPhoto();
                            }
                        }}
                        aria-label={onOpenPhoto ? 'Apri la foto' : undefined}
                        className="block cursor-pointer overflow-hidden rounded-[14px] bg-secondary outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
                    >
                        <img
                            src={photo.src ?? undefined}
                            alt={message.body ?? 'Foto'}
                            draggable={false}
                            loading="lazy"
                            decoding="async"
                            width={photo.width ?? undefined}
                            height={photo.height ?? undefined}
                            style={{
                                maxHeight: PHOTO_MAX_H,
                                ...(photo.width && photo.height
                                    ? {
                                          aspectRatio: `${photo.width} / ${photo.height}`,
                                      }
                                    : {}),
                            }}
                            className="block h-auto w-full object-cover"
                        />
                    </div>
                    {photoOnly && time && (
                        <span className="absolute right-2 bottom-2 rounded-full bg-foreground/55 px-2 py-0.5 text-[11px] leading-3.5 text-background tabular-nums backdrop-blur-sm">
                            {time}
                        </span>
                    )}
                </div>
            )}

            {attachment?.kind === 'pdf' && attachment.href && (
                <a
                    href={attachment.href}
                    download
                    className={cn(
                        'mb-1 flex items-center gap-2.5 rounded-xl px-2.5 py-2 hover:opacity-90',
                        message.mine
                            ? 'bg-primary-foreground/15'
                            : 'bg-secondary',
                    )}
                >
                    <span
                        className={cn(
                            'flex size-9 flex-none items-center justify-center rounded-lg',
                            message.mine
                                ? 'bg-primary-foreground/20'
                                : 'bg-card text-primary',
                        )}
                    >
                        <FileText aria-hidden="true" className="size-5" />
                    </span>
                    <span className="flex min-w-0 flex-col">
                        <span className="truncate text-sm font-semibold">
                            {attachment.name ?? 'Scheda.pdf'}
                        </span>
                        <span className="text-xs tabular-nums opacity-75">
                            PDF · {formatFileSize(attachment.size)}
                        </span>
                    </span>
                    <Download
                        aria-label="Scarica"
                        className="ml-1 size-4 flex-none"
                    />
                </a>
            )}

            {attachment?.kind === 'audio' && attachment.src && (
                <VoiceNote
                    src={attachment.src}
                    duration={attachment.duration ?? null}
                    mine={message.mine}
                />
            )}

            {attachment?.expired && (
                <div
                    className={cn(
                        'mb-1 flex items-center gap-2 rounded-xl border border-dashed px-2.5 py-2 text-[13px]',
                        message.mine
                            ? 'border-primary-foreground/40 text-primary-foreground/85'
                            : 'border-border text-muted-foreground',
                    )}
                >
                    {attachment.kind === 'photo' ? (
                        <ImageOff
                            aria-hidden="true"
                            className="size-4 flex-none"
                        />
                    ) : attachment.kind === 'audio' ? (
                        <MicOff
                            aria-hidden="true"
                            className="size-4 flex-none"
                        />
                    ) : (
                        <FileText
                            aria-hidden="true"
                            className="size-4 flex-none"
                        />
                    )}
                    <span className="min-w-0 truncate">
                        {attachment.kind === 'photo'
                            ? 'Foto non più disponibile'
                            : attachment.kind === 'audio'
                              ? 'Vocale non più disponibile'
                              : `PDF non più disponibile${attachment.name ? ` · ${attachment.name}` : ''}`}
                    </span>
                </div>
            )}

            {(message.body || (!photoOnly && time) || warn) && (
                <div
                    className={cn(
                        'flex flex-col gap-0.5',
                        photo && 'px-2.5 pt-1.5 pb-1',
                    )}
                >
                    {message.body && (
                        <p className="text-base leading-5.5 break-words whitespace-pre-line">
                            {linkify(message.body).map((part, index) =>
                                part.href ? (
                                    <a
                                        key={index}
                                        href={part.href}
                                        target="_blank"
                                        rel="noopener noreferrer nofollow"
                                        className="break-all underline underline-offset-2"
                                    >
                                        {part.text}
                                    </a>
                                ) : (
                                    part.text
                                ),
                            )}
                        </p>
                    )}
                    {(warn || (!photoOnly && time)) && (
                        <span className="flex items-center justify-end gap-2 text-[11px] leading-3.5 opacity-70">
                            {warn && attachment?.expiresAt && (
                                <span>{expiryLabel(attachment.expiresAt)}</span>
                            )}
                            {!photoOnly && time && (
                                <span className="flex items-center gap-0.5 tabular-nums">
                                    {message.editedAt && (
                                        <span className="mr-1">Modificato</span>
                                    )}
                                    {time}
                                    {message.mine && (
                                        <Check
                                            aria-hidden="true"
                                            className="size-3"
                                        />
                                    )}
                                </span>
                            )}
                        </span>
                    )}
                </div>
            )}
        </div>
    );
}

/** "Oggi", "Ieri" or "Martedì 6 ottobre". */
function dayLabel(iso: string): string {
    const day = dayKey(iso);

    if (day === dayKey(new Date().toISOString())) {
        return 'Oggi';
    }

    if (day === dayKey(new Date(Date.now() - 86400000).toISOString())) {
        return 'Ieri';
    }

    return formatDateLong(iso);
}

/** Active in the last minutes: "Online". */
const ONLINE_MINUTES = 5;

/**
 * "Online", "Ultimo accesso oggi alle 10:02", "… ieri alle 18:40",
 * "… il 3 nov": from when the other person last used the site; null when
 * never (the subtitle stays).
 */
function presenceOf(lastActiveAt: string | null): string | null {
    if (lastActiveAt === null) {
        return null;
    }

    const now = new Date();
    const minutes = (now.getTime() - new Date(lastActiveAt).getTime()) / 60000;

    if (minutes < ONLINE_MINUTES) {
        return 'Online';
    }

    const day = romeParts(lastActiveAt).date;
    const today = romeParts(now).date;
    const yesterday = romeParts(new Date(now.getTime() - 86400000)).date;

    if (day === today) {
        return `Ultimo accesso oggi alle ${formatTime(lastActiveAt)}`;
    }

    if (day === yesterday) {
        return `Ultimo accesso ieri alle ${formatTime(lastActiveAt)}`;
    }

    return `Ultimo accesso il ${formatDayMonthShort(day)}`;
}
