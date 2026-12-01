import * as DialogPrimitive from '@radix-ui/react-dialog';
import { Copy, Download, Pencil, Reply, Share, Trash2 } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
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

type MessageActionsProps = {
    /** The held message and where its bubble was; null when closed. */
    target: { message: ChatMessage; rect: DOMRect } | null;
    onClose: () => void;
    onAction: (action: MessageAction, message: ChatMessage) => void;
    /** The bubble again, lifted over the veil. */
    renderBubble: (message: ChatMessage) => ReactNode;
};

/** Space for the menu under (or over) the bubble. */
const MENU_PX = 300;
const GAP_PX = 12;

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

    // The bubble where it was, moved so that it and the menu fit on screen.
    const height = typeof window === 'undefined' ? 800 : window.innerHeight;
    const rect = target?.rect;
    const bubbleHeight = Math.min(rect?.height ?? 0, height - MENU_PX - 48);
    const top = Math.max(
        16,
        Math.min(rect?.top ?? 0, height - bubbleHeight - MENU_PX - GAP_PX),
    );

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

    // iOS: the see-through menu, thin lines between the rows.
    const rowClassName = ios
        ? 'flex h-11 w-full items-center justify-between gap-3 px-4 text-left text-[17px] outline-none active:bg-white/10 focus-visible:bg-white/10'
        : 'flex h-12 w-full items-center justify-between gap-3 rounded-xl px-3.5 text-left text-[16px] font-semibold outline-none hover:bg-white/6 focus-visible:bg-white/8';

    return (
        <DialogPrimitive.Root
            open={target !== null}
            onOpenChange={(open) => !open && close()}
        >
            <DialogPrimitive.Portal>
                {/* A light veil: the chat stays in sight behind. */}
                <DialogPrimitive.Overlay className="theme-dark fixed inset-0 z-50 bg-black/30! data-[state=open]:animate-in data-[state=open]:fade-in-0" />
                {/* bg-transparent!: .theme-dark paints the black of the
                    dark pages, and this layer covers the whole screen. */}
                <DialogPrimitive.Content
                    aria-describedby={undefined}
                    className="theme-dark pointer-events-none fixed inset-0 z-50 bg-transparent! outline-none"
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
                        onClick={close}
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
                                {renderBubble(message)}
                            </div>
                            <div
                                className={cn(
                                    'pointer-events-auto animate-in shadow-[0_24px_60px_rgba(0,0,0,0.6)] duration-150 fade-in-0 zoom-in-95',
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
