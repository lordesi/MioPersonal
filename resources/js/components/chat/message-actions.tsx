import * as DialogPrimitive from '@radix-ui/react-dialog';
import { Copy, Download, Pencil, Reply, Trash2 } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useState } from 'react';
import type { ReactNode } from 'react';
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
    /** The bubble again, lifted over the dark veil. */
    renderBubble: (message: ChatMessage) => ReactNode;
};

/** Space for the menu under (or over) the bubble. */
const MENU_PX = 260;
const GAP_PX = 12;

/**
 * The menu of a held message, as on WhatsApp: the chat goes dark, the
 * bubble stays in sight, and next to it the list in the dark style of the
 * menus (choice-menu.ts). "Elimina" asks: for everyone (one's own, within
 * 48 hours) or only for me.
 */
export default function MessageActions({
    target,
    onClose,
    onAction,
    renderBubble,
}: MessageActionsProps) {
    const [confirming, setConfirming] = useState(false);
    const message = target?.message ?? null;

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

    // The bubble where it was, moved so that it and the menu fit on screen.
    const height = typeof window === 'undefined' ? 800 : window.innerHeight;
    const rect = target?.rect;
    const bubbleHeight = Math.min(rect?.height ?? 0, height - MENU_PX - 48);
    const top = Math.max(
        16,
        Math.min(rect?.top ?? 0, height - bubbleHeight - MENU_PX - GAP_PX),
    );

    const items: {
        /** None for "Scarica": a link. */
        action?: MessageAction | 'delete';
        label: string;
        icon: LucideIcon;
        href?: string;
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

        if (message.attachment?.href && message.attachment.kind !== 'audio') {
            items.push({
                label: 'Scarica',
                icon: Download,
                href: message.attachment.href,
            });
        }
    }

    items.push({
        action: 'delete',
        label: 'Elimina',
        icon: Trash2,
        danger: true,
    });

    const rowClassName =
        'flex h-12 w-full items-center justify-between gap-3 rounded-xl px-3.5 text-left text-[16px] font-semibold outline-none hover:bg-white/6 focus-visible:bg-white/8';

    return (
        <DialogPrimitive.Root
            open={target !== null}
            onOpenChange={(open) => !open && close()}
        >
            <DialogPrimitive.Portal>
                {/* A light veil: the chat stays in sight behind. */}
                <DialogPrimitive.Overlay className="theme-dark fixed inset-0 z-50 bg-black/45! backdrop-blur-[2px] data-[state=open]:animate-in data-[state=open]:fade-in-0" />
                <DialogPrimitive.Content
                    aria-describedby={undefined}
                    className="theme-dark pointer-events-none fixed inset-0 z-50 outline-none"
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
                            <div className="pointer-events-auto w-62 animate-in rounded-2xl bg-[#1c1e21] p-1.5 shadow-[0_24px_60px_rgba(0,0,0,0.6)] duration-150 fade-in-0 zoom-in-95">
                                {confirming ? (
                                    <>
                                        <p className="px-3.5 pt-2 pb-1.5 text-[13px] leading-4.5 text-muted-foreground">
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

                                        return item.href ? (
                                            <a
                                                key={item.label}
                                                href={item.href}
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
                                                    } else if (item.action) {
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
