import { Head } from '@inertiajs/react';
import ChatView from '@/components/chat/chat-view';
import { messages } from '@/routes/trainer';
import type { ChatConversation, ChatThread } from '@/types';

type MessagesProps = {
    conversations: ChatConversation[];
    selected: ChatThread | null;
};

/**
 * The Inbox of the trainer (design "Trainer · Inbox · nuovo"): the chats
 * with the clients who have an account, and the notifications. Drawn by
 * ChatView, the same of the client.
 */
export default function Messages({ conversations, selected }: MessagesProps) {
    return (
        <>
            <Head title="Inbox" />

            <ChatView
                conversations={conversations}
                selected={selected}
                baseHref={messages.url()}
                emptyTitle="Ancora nessun messaggio"
                emptyDescription="Qui trovi le chat con i tuoi clienti."
            />
        </>
    );
}

Messages.layout = { section: 'messages', fill: true };
