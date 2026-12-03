import { Head } from '@inertiajs/react';
import ChatView from '@/components/chat/chat-view';
import { messages } from '@/routes/client';
import type { ChatConversation, ChatThread } from '@/types';

type MessagesProps = {
    conversations: ChatConversation[];
    selected: ChatThread | null;
};

/**
 * The Inbox of the client: the chats with the trainers who have them among
 * their clients, and the notifications. Drawn by ChatView.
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
                emptyDescription="Dopo la prima seduta potrai scrivere qui al tuo trainer."
            />
        </>
    );
}

Messages.layout = { section: 'messages', fill: true };
