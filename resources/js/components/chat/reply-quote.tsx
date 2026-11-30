import { FileText, Image, Mic } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { ChatReply } from '@/types';

/**
 * The quote of a reply, as on WhatsApp: a turquoise bar, "Tu" or the
 * other person's name, the text or "Foto". Over the bubble and over the box
 * while answering.
 */
export default function ReplyQuote({
    reply,
    otherName,
    onMine = false,
    onClick,
    className,
}: {
    reply: ChatReply;
    otherName: string;
    /** Inside a bubble of mine (turquoise): darker colours. */
    onMine?: boolean;
    onClick?: () => void;
    className?: string;
}) {
    const Icon =
        reply.kind === 'photo'
            ? Image
            : reply.kind === 'audio'
              ? Mic
              : reply.kind === 'pdf'
                ? FileText
                : null;
    const content = (
        <>
            <span
                className={cn(
                    'text-[13px] leading-4 font-bold',
                    onMine ? 'text-primary-foreground' : 'text-brand',
                )}
            >
                {reply.mine ? 'Tu' : otherName}
            </span>
            <span
                className={cn(
                    'flex min-w-0 items-center gap-1 text-[13px] leading-4.5',
                    onMine
                        ? 'text-primary-foreground/80'
                        : 'text-muted-foreground',
                )}
            >
                {Icon && (
                    <Icon aria-hidden="true" className="size-3.5 flex-none" />
                )}
                <span className="line-clamp-2 break-words">{reply.text}</span>
            </span>
        </>
    );
    const classes = cn(
        'flex min-w-0 flex-col gap-0.5 rounded-xl border-l-[3px] py-1.5 pr-2.5 pl-2 text-left',
        onMine
            ? 'border-primary-foreground/70 bg-primary-foreground/15'
            : 'border-brand bg-white/6',
        className,
    );

    return onClick ? (
        <button
            type="button"
            onClick={onClick}
            className={cn(classes, 'outline-none focus-visible:ring-2')}
        >
            {content}
        </button>
    ) : (
        <div className={classes}>{content}</div>
    );
}
