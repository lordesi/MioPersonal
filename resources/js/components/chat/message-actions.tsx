import * as DialogPrimitive from '@radix-ui/react-dialog';
import { Copy, Download, Pencil, Reply, Share, Trash2 } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { isIos } from '@/lib/pwa';
import { cn } from '@/lib/utils';
import type { ChatMessage } from '@/types';

export type MessageAction =
    | 'reply'
    | 'copy'
    | 'edit'
    | 'delete-all'
    | 'delete-me';

export type HeldMessage = {
    message: ChatMessage;
    /** Where its bubble is on screen. */
    rect: DOMRect;
    /** Drawn as in the chat: the pointed corner, the time. */
    tail: boolean;
    showTime: boolean;
};

type MessageActionsProps = {
    /** The held message and where its bubble was; null when closed. */
    target: HeldMessage | null;
    onClose: () => void;
    onAction: (action: MessageAction, message: ChatMessage) => void;
    /** The bubble again, over the veil (the one in the chat is hidden). */
    renderBubble: (held: HeldMessage) => ReactNode;
};

/** Between the bubble and the menu, and from the edges of the screen. */
const GAP_PX = 12;
const EDGE_PX = 16;
/** The slide of the bubble up over the menu, and back. */
const MOVE_MS = 250;

/**
 * The menu of a held message, as on WhatsApp: over the chat, which stays in
 * sight under a light veil, the bubble lifted and next to it the list: on
 * iPhone and iPad drawn like the menu of iOS, elsewhere in the dark style of
 * the menus (choice-menu.ts). A tap outside closes it. "Elimina" asks: for
 * everyone (one's own, within 48 hours) or only for me.
 */
export default function MessageActions({
    target,
    onClose,
    onAction,
    renderBubble,
}: MessageActionsProps) {
    const [confirming, setConfirming] = useState(false);
    const [ios, setIos] = useState(false);
    // The menu as drawn, to place it under the bubble.
    const menuRef = useRef<HTMLDivElement>(null);
    const [menuHeight, setMenuHeight] = useState<number | null>(null);
    // false: the bubble still where it is in the chat; true: moved so that
    // the menu fits under it.
    const [settled, setSettled] = useState(false);
    const [leaving, setLeaving] = useState(false);
    // A photo or a PDF ready for the share sheet of the phone (on iPhone
    // "Salva immagine"): fetched as the menu opens, because the sheet has to
    // open right on the tap.
    const [shareFile, setShareFile] = useState<File | null>(null);
    const message = target?.message ?? null;
    const attachment = message?.unsent ? null : message?.attachment;
    const fileHref =
        attachment && !attachment.expired && attachment.kind !== 'audio'
            ? (attachment.href ?? null)
            : null;

    useEffect(() => {
        setIos(isIos());
    }, []);

    useEffect(() => {
        setShareFile(null);

        if (fileHref === null || typeof navigator.canShare !== 'function') {
            return;
        }

        const controller = new AbortController();

        fetch(fileHref, { signal: controller.signal })
            .then((response) => (response.ok ? response.blob() : null))
            .then((blob) => {
                if (blob === null) {
                    return;
                }

                const file = new File([blob], fileName(fileHref, blob.type), {
                    type: blob.type,
                });

                if (navigator.canShare({ files: [file] })) {
                    setShareFile(file);
                }
            })
            .catch(() => {});

        return () => controller.abort();
    }, [fileHref]);

    useLayoutEffect(() => {
        setMenuHeight(menuRef.current?.offsetHeight ?? null);
    }, [target, confirming, ios, shareFile]);

    // Opened: first in its place, then (two frames on) slid where it fits.
    useEffect(() => {
        setSettled(false);
        setLeaving(false);

        if (target === null) {
            return;
        }

        let frame = requestAnimationFrame(() => {
            frame = requestAnimationFrame(() => setSettled(true));
        });

        return () => cancelAnimationFrame(frame);
    }, [target]);

    const close = () => {
        setConfirming(false);
        onClose();
    };

    const run = (action: MessageAction) => {
        if (message) {
            onAction(action, message);
        }

        close();
    };

    const share = () => {
        if (shareFile) {
            navigator.share({ files: [shareFile] }).catch(() => {});
        }

        close();
    };

    const items: {
        action: MessageAction | 'delete' | 'share' | 'download';
        label: string;
        icon: LucideIcon;
        danger?: boolean;
    }[] = [];

    if (message && !message.unsent) {
        items.push({ action: 'reply', label: 'Rispondi', icon: Reply });

        if (message.body) {
            items.push({ action: 'copy', label: 'Copia', icon: Copy });
        }

        if (message.canEdit) {
            items.push({ action: 'edit', label: 'Modifica', icon: Pencil });
        }

        if (shareFile) {
            items.push({ action: 'share', label: 'Condividi', icon: Share });
        }

        if (fileHref) {
            items.push({
                action: 'download',
                label: 'Scarica',
                icon: Download,
            });
        }
    }

    items.push({
        action: 'delete',
        label: 'Elimina',
        icon: Trash2,
        danger: true,
    });

    // The bubble stays where it is and the menu opens under it; near the
    // bottom (the last messages) the bubble slides up just enough.
    const height = typeof window === 'undefined' ? 800 : window.innerHeight;
    const rect = target?.rect;
    const menu =
        menuHeight ?? (ios ? 44 : 48) * (confirming ? 4 : items.length) + 12;
    const bubbleHeight = Math.min(
        rect?.height ?? 0,
        height - menu - GAP_PX - EDGE_PX * 2,
    );
    const fits =
        (rect?.top ?? 0) + bubbleHeight + GAP_PX + menu <= height - EDGE_PX;
    const top = fits
        ? (rect?.top ?? 0)
        : Math.max(EDGE_PX, height - EDGE_PX - menu - GAP_PX - bubbleHeight);
    const moveBy = (rect?.top ?? 0) - top;
    const atRest = !settled || leaving;

    // A tap outside: the bubble slides back into the chat, then it closes.
    const dismiss = () => {
        if (leaving) {
            return;
        }

        if (moveBy === 0 || reducedMotion()) {
            close();

            return;
        }

        setLeaving(true);
        window.setTimeout(close, MOVE_MS);
    };

    // iOS: the see-through menu, thin lines between the rows.
    const rowClassName = ios
        ? 'flex h-11 w-full items-center justify-between gap-3 px-4 text-left text-[17px] outline-none active:bg-white/10 focus-visible:bg-white/10'
        : 'flex h-12 w-full items-center justify-between gap-3 rounded-xl px-3.5 text-left text-[16px] font-semibold outline-none hover:bg-white/6 focus-visible:bg-white/8';

    return (
        <DialogPrimitive.Root
            open={target !== null}
            onOpenChange={(open) => !open && dismiss()}
        >
            <DialogPrimitive.Portal>
                {/* A light veil: the chat stays in sight behind. */}
                <DialogPrimitive.Overlay
                    className={cn(
                        'theme-dark fixed inset-0 z-50 bg-black/30! transition-opacity duration-200 data-[state=open]:animate-in data-[state=open]:fade-in-0',
                        leaving && 'opacity-0',
                    )}
                />
                {/* bg-transparent!: .theme-dark paints the black of the
                    dark pages, and this layer covers the whole screen. */}
                <DialogPrimitive.Content
                    aria-describedby={undefined}
                    // No selecting the words of the menu with a long press.
                    className="theme-dark pointer-events-none fixed inset-0 z-50 bg-transparent! outline-none select-none [-webkit-touch-callout:none]"
                >
                    <DialogPrimitive.Title className="sr-only">
                        Azioni sul messaggio
                    </DialogPrimitive.Title>
                    {/* A tap anywhere outside the menu: back to the chat. A
                        button, as iPhone sends no click to a plain veil. */}
                    <button
                        type="button"
                        tabIndex={-1}
                        aria-label="Chiudi"
                        onClick={dismiss}
                        className="pointer-events-auto absolute inset-0 cursor-default outline-none"
                    />
                    {message && rect && (
                        <div
                            className={cn(
                                'absolute flex max-w-[86vw] flex-col gap-3',
                                message.mine ? 'items-end' : 'items-start',
                            )}
                            style={{
                                top,
                                ...(message.mine
                                    ? { right: window.innerWidth - rect.right }
                                    : { left: rect.left }),
                                transform:
                                    atRest && moveBy !== 0
                                        ? `translateY(${moveBy}px)`
                                        : undefined,
                                transition: settled
                                    ? `transform ${MOVE_MS}ms cubic-bezier(0.2, 0.8, 0.2, 1)`
                                    : undefined,
                            }}
                        >
                            <div
                                aria-hidden="true"
                                className="pointer-events-none flex flex-col overflow-hidden rounded-[20px]"
                                style={{
                                    width: rect.width,
                                    maxHeight: bubbleHeight,
                                }}
                            >
                                {renderBubble(target)}
                            </div>
                            <div
                                ref={menuRef}
                                className={cn(
                                    'pointer-events-auto animate-in shadow-[0_24px_60px_rgba(0,0,0,0.6)] transition-opacity duration-150 fade-in-0 zoom-in-95',
                                    leaving && 'opacity-0',
                                    ios
                                        ? 'w-62.5 divide-y divide-white/12 overflow-hidden rounded-[14px] bg-[rgba(44,44,46,0.8)] backdrop-blur-2xl backdrop-saturate-150'
                                        : 'w-62 rounded-2xl bg-[#1c1e21] p-1.5',
                                )}
                            >
                                {confirming ? (
                                    <>
                                        <p
                                            className={cn(
                                                'text-[13px] leading-4.5 text-muted-foreground',
                                                ios
                                                    ? 'px-4 py-2.5 text-center'
                                                    : 'px-3.5 pt-2 pb-1.5',
                                            )}
                                        >
                                            Eliminare il messaggio?
                                        </p>
                                        {message.canUnsend && (
                                            <ActionRow
                                                className={cn(
                                                    rowClassName,
                                                    'text-destructive',
                                                )}
                                                onClick={() =>
                                                    run('delete-all')
                                                }
                                            >
                                                Elimina per tutti
                                            </ActionRow>
                                        )}
                                        <ActionRow
                                            className={cn(
                                                rowClassName,
                                                'text-destructive',
                                            )}
                                            onClick={() => run('delete-me')}
                                        >
                                            Elimina per me
                                        </ActionRow>
                                        <ActionRow
                                            className={rowClassName}
                                            onClick={close}
                                        >
                                            Annulla
                                        </ActionRow>
                                    </>
                                ) : (
                                    items.map((item) => {
                                        const content = (
                                            <>
                                                {item.label}
                                                <item.icon
                                                    aria-hidden="true"
                                                    className="size-5"
                                                />
                                            </>
                                        );
                                        const className = cn(
                                            rowClassName,
                                            item.danger && 'text-destructive',
                                        );

                                        return item.action === 'download' &&
                                            fileHref ? (
                                            <a
                                                key={item.label}
                                                href={fileHref}
                                                download
                                                onClick={close}
                                                className={className}
                                            >
                                                {content}
                                            </a>
                                        ) : (
                                            <ActionRow
                                                key={item.label}
                                                className={className}
                                                onClick={() => {
                                                    if (
                                                        item.action === 'delete'
                                                    ) {
                                                        setConfirming(true);
                                                    } else if (
                                                        item.action === 'share'
                                                    ) {
                                                        share();
                                                    } else if (
                                                        item.action !==
                                                        'download'
                                                    ) {
                                                        run(item.action);
                                                    }
                                                }}
                                            >
                                                {content}
                                            </ActionRow>
                                        );
                                    })
                                )}
                            </div>
                        </div>
                    )}
                </DialogPrimitive.Content>
            </DialogPrimitive.Portal>
        </DialogPrimitive.Root>
    );
}

function reducedMotion(): boolean {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** The name of the shared file: the end of its address, or a plain one. */
function fileName(href: string, type: string): string {
    const last = new URL(href, window.location.href).pathname.split('/').pop();

    if (last?.includes('.')) {
        return decodeURIComponent(last);
    }

    return type === 'application/pdf' ? 'scheda.pdf' : 'foto.jpg';
}

function ActionRow({
    className,
    onClick,
    children,
}: {
    className: string;
    onClick: () => void;
    children: ReactNode;
}) {
    return (
        <button type="button" onClick={onClick} className={className}>
            {children}
        </button>
    );
}
