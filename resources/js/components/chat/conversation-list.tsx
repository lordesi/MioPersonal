import { Link } from '@inertiajs/react';
import {
    Ban,
    CheckCheck,
    FileText,
    Image,
    Mic,
    Pin,
    PinOff,
    Trash2,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { MouseEvent, PointerEvent } from 'react';
import { toast } from 'sonner';
import { CountPill } from '@/components/mp/area-bits';
import ConfirmDialog from '@/components/shared/confirm-dialog';
import { Initials } from '@/components/trainer/ui/bits';
import { clearConversation, pinConversation } from '@/lib/chat';
import { formatDayShort, formatTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { ChatConversation } from '@/types';

type ConversationListProps = {
    conversations: ChatConversation[];
    selectedId: number | null;
    /** The address of a conversation: "?con=12" on the page. */
    hrefFor: (recordId: number) => string;
    /** After "Elimina chat" (a button behind the row). */
    onCleared: (recordId: number) => void;
    /** After "Fissa" or "Sblocca": the order of the list changes. */
    onPinned: () => void;
};

/** The width of each button behind a row. */
const ACTION_PX = 80;

/** A finger moving more than this sideways is a swipe, not a tap. */
const MOVE_PX = 8;

/** Held this long without moving: the buttons show, as with a swipe. */
const HOLD_MS = 450;

/**
 * The chats of the Inbox (design "Inbox · chat · nuovo"), the pinned ones
 * first and then the latest: the photo, the name in bold while something is
 * unread, the time, the last message with the turquoise number, the
 * discipline under it. As on WhatsApp, a row swiped left or right (or held,
 * or right clicked) shows "Fissa" and "Elimina" behind it.
 */
export default function ConversationList({
    conversations,
    selectedId,
    hrefFor,
    onCleared,
    onPinned,
}: ConversationListProps) {
    // "Elimina chat": asked before.
    const [clearing, setClearing] = useState<ChatConversation | null>(null);
    // The row with its buttons in sight: one at a time.
    const [openId, setOpenId] = useState<number | null>(null);

    const clear = async (conversation: ChatConversation) => {
        try {
            await clearConversation(conversation.recordId);
            toast.success('Chat eliminata');
            onCleared(conversation.recordId);
        } catch {
            toast.error('Non siamo riusciti a eliminare la chat. Riprova.');
        }
    };

    const togglePin = async (conversation: ChatConversation) => {
        setOpenId(null);

        try {
            await pinConversation(conversation.recordId, !conversation.pinned);
            toast.success(
                conversation.pinned
                    ? 'Chat tolta dai fissati'
                    : 'Chat fissata in alto',
            );
            onPinned();
        } catch {
            toast.error('Non siamo riusciti a fissare la chat. Riprova.');
        }
    };

    return (
        <>
            <ul className="-mx-4 flex flex-col py-2 md:mx-0">
                {conversations.map((conversation) => (
                    <li key={conversation.recordId}>
                        <Row
                            conversation={conversation}
                            active={conversation.recordId === selectedId}
                            href={hrefFor(conversation.recordId)}
                            open={openId === conversation.recordId}
                            onOpenChange={(open) =>
                                setOpenId(open ? conversation.recordId : null)
                            }
                            onPin={() => void togglePin(conversation)}
                            onClear={
                                conversation.lastMessage === null
                                    ? undefined
                                    : () => {
                                          setOpenId(null);
                                          setClearing(conversation);
                                      }
                            }
                        />
                    </li>
                ))}
            </ul>
            <ConfirmDialog
                open={clearing !== null}
                onOpenChange={(open) => !open && setClearing(null)}
                title={`Eliminare la chat con ${clearing?.name.split(' ')[0] ?? ''}?`}
                description="I messaggi spariscono solo per te: l’altra persona continua a vederli. I nuovi messaggi arriveranno qui come sempre."
                confirmLabel="Elimina chat"
                cancelLabel="Annulla"
                destructive
                onConfirm={() => clearing && void clear(clearing)}
            />
        </>
    );
}

function Row({
    conversation,
    active,
    href,
    open,
    onOpenChange,
    onPin,
    onClear,
}: {
    conversation: ChatConversation;
    active: boolean;
    href: string;
    /** The buttons in sight. */
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onPin: () => void;
    /** None without messages: nothing to delete. */
    onClear?: () => void;
}) {
    const actionsPx = ACTION_PX * (onClear ? 2 : 1);
    // Where the buttons show: on the right (-1, row swiped left) or on the left (1).
    const [side, setSide] = useState<-1 | 1>(-1);
    // The row following the finger; null when it rests.
    const [drag, setDrag] = useState<number | null>(null);
    const start = useRef<{ x: number; y: number; from: number } | null>(null);
    const swiping = useRef(false);
    // The click that ends a swipe or a hold does not open the chat.
    const swallowClick = useRef(false);
    const timer = useRef<number | null>(null);
    const resting = open ? side * actionsPx : 0;
    const offset = drag ?? resting;

    const stopTimer = () => {
        if (timer.current !== null) {
            window.clearTimeout(timer.current);
            timer.current = null;
        }
    };

    useEffect(() => stopTimer, []);

    const reveal = (towards: -1 | 1) => {
        setSide(towards);
        onOpenChange(true);
    };

    const onPointerDown = (event: PointerEvent<HTMLElement>) => {
        // The mouse uses the right click.
        if (event.pointerType === 'mouse') {
            return;
        }

        swiping.current = false;
        start.current = { x: event.clientX, y: event.clientY, from: resting };
        stopTimer();

        if (!open) {
            timer.current = window.setTimeout(() => {
                timer.current = null;
                start.current = null;
                swallowClick.current = true;
                navigator.vibrate?.(10);
                reveal(-1);
            }, HOLD_MS);
        }
    };

    const onPointerMove = (event: PointerEvent<HTMLElement>) => {
        if (start.current === null) {
            return;
        }

        const dx = event.clientX - start.current.x;
        const dy = event.clientY - start.current.y;

        if (Math.abs(dx) > MOVE_PX || Math.abs(dy) > MOVE_PX) {
            stopTimer();
        }

        if (!swiping.current) {
            if (Math.abs(dx) > MOVE_PX && Math.abs(dx) > Math.abs(dy)) {
                swiping.current = true;
            } else if (Math.abs(dy) > MOVE_PX) {
                // A scroll of the list, not a swipe.
                start.current = null;

                return;
            } else {
                return;
            }
        }

        setDrag(
            Math.max(
                -actionsPx - 24,
                Math.min(actionsPx + 24, start.current.from + dx),
            ),
        );
    };

    const onPointerEnd = () => {
        stopTimer();
        start.current = null;

        if (!swiping.current) {
            return;
        }

        swiping.current = false;
        swallowClick.current = true;
        const at = drag ?? 0;
        setDrag(null);

        if (Math.abs(at) > actionsPx / 2) {
            reveal(at < 0 ? -1 : 1);
        } else {
            onOpenChange(false);
        }
    };

    const onClickCapture = (event: MouseEvent<HTMLElement>) => {
        // A tap on a row with its buttons in sight closes them.
        if (swallowClick.current || open) {
            swallowClick.current = false;
            event.preventDefault();
            event.stopPropagation();

            if (open) {
                onOpenChange(false);
            }
        }
    };

    const onContextMenu = (event: MouseEvent<HTMLElement>) => {
        event.preventDefault();

        // A hold on Android also fires it: the buttons are already there.
        if (!open && !swallowClick.current) {
            reveal(-1);
        }
    };

    const last = conversation.lastMessage;
    const unread = conversation.unread;
    const count = conversation.unreadCount ?? 0;
    const AttachmentIcon =
        last?.attachment === 'photo'
            ? Image
            : last?.attachment === 'pdf'
              ? FileText
              : last?.attachment === 'audio'
                ? Mic
                : null;
    const buttonClassName =
        'flex h-full flex-col items-center justify-center gap-1 text-[13px] font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset';

    return (
        <div className="relative overflow-hidden md:rounded-2xl">
            {offset !== 0 && (
                <div
                    className={cn(
                        'absolute inset-y-0 flex',
                        offset < 0 ? 'right-0' : 'left-0',
                    )}
                >
                    <button
                        type="button"
                        onClick={onPin}
                        className={cn(
                            buttonClassName,
                            'bg-secondary text-foreground',
                        )}
                        style={{ width: ACTION_PX }}
                    >
                        {conversation.pinned ? (
                            <PinOff aria-hidden="true" className="size-5.5" />
                        ) : (
                            <Pin aria-hidden="true" className="size-5.5" />
                        )}
                        {conversation.pinned ? 'Sblocca' : 'Fissa'}
                    </button>
                    {onClear && (
                        <button
                            type="button"
                            onClick={onClear}
                            className={cn(
                                buttonClassName,
                                'bg-destructive text-white',
                            )}
                            style={{ width: ACTION_PX }}
                        >
                            <Trash2 aria-hidden="true" className="size-5.5" />
                            Elimina
                        </button>
                    )}
                </div>
            )}
            <Link
                href={href}
                preserveScroll
                aria-current={active ? 'page' : undefined}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerEnd}
                onPointerCancel={onPointerEnd}
                onClickCapture={onClickCapture}
                onContextMenu={onContextMenu}
                style={
                    offset !== 0
                        ? { transform: `translateX(${offset}px)` }
                        : undefined
                }
                className={cn(
                    'relative flex touch-pan-y items-center gap-3.5 px-4 py-3 outline-none select-none [-webkit-touch-callout:none] after:absolute after:right-0 after:bottom-0 after:left-18.5 after:h-px after:bg-separator focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset md:after:hidden',
                    drag === null &&
                        'transition-transform duration-200 ease-out',
                    // Opaque: the buttons stay hidden behind the row.
                    active
                        ? 'bg-card'
                        : 'bg-background active:bg-[#0d0d0d] md:hover:bg-[#0d0d0d]',
                )}
            >
                <Initials
                    name={conversation.name}
                    src={conversation.avatar}
                    size={52}
                    className="text-base"
                />
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="flex items-baseline gap-2">
                        <span
                            className={cn(
                                'min-w-0 flex-1 truncate text-[17px] leading-5.5',
                                unread ? 'font-bold' : 'font-semibold',
                            )}
                        >
                            {conversation.name}
                        </span>
                        {conversation.pinned && (
                            <Pin
                                aria-label="Chat fissata"
                                className="size-3.5 flex-none self-center text-muted-foreground"
                            />
                        )}
                        {last?.at && (
                            <span className="flex-none text-[13px] leading-4.5 text-muted-foreground tabular-nums">
                                {shortDate(last.at)}
                            </span>
                        )}
                    </span>
                    <span className="flex items-center gap-2">
                        <span
                            className={cn(
                                'flex min-w-0 flex-1 items-center gap-1 text-[15px] leading-5',
                                unread
                                    ? 'text-foreground'
                                    : 'text-muted-foreground',
                            )}
                        >
                            {last === null ? (
                                <span className="truncate">
                                    Nessun messaggio: scrivi per primo
                                </span>
                            ) : (
                                <>
                                    {last.mine && (
                                        <>
                                            <CheckCheck
                                                aria-hidden="true"
                                                className="size-4 flex-none text-brand"
                                            />
                                            <span className="flex-none">
                                                Tu:
                                            </span>
                                        </>
                                    )}
                                    {last.unsent && (
                                        <Ban
                                            aria-hidden="true"
                                            className="size-3.5 flex-none"
                                        />
                                    )}
                                    {AttachmentIcon && (
                                        <AttachmentIcon
                                            aria-hidden="true"
                                            className="size-3.5 flex-none"
                                        />
                                    )}
                                    <span className="truncate">
                                        {last.text}
                                    </span>
                                </>
                            )}
                        </span>
                        {unread && (
                            <CountPill className="flex-none">
                                <span
                                    aria-label={
                                        count > 1
                                            ? `${count} messaggi nuovi`
                                            : 'Messaggi nuovi'
                                    }
                                >
                                    {count > 0 ? count : ''}
                                </span>
                            </CountPill>
                        )}
                    </span>
                    {conversation.subtitle && (
                        <span className="truncate text-[13px] leading-4.5 text-muted-foreground">
                            {conversation.subtitle}
                        </span>
                    )}
                </span>
            </Link>
        </div>
    );
}

/** Lower case, without accents: "Niccolò" is found with "nicco". */
export function normalize(value: string): string {
    return value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/** "14:05" today, "Mar 6 ott" before. */
export function shortDate(iso: string): string {
    const day = (date: Date) =>
        date.toLocaleDateString('it-IT', { timeZone: 'Europe/Rome' });

    return day(new Date(iso)) === day(new Date())
        ? formatTime(iso)
        : formatDayShort(iso);
}
