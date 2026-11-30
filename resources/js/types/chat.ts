/** A photo, a PDF or a voice message (MessagesController::message). */
export type ChatAttachment = {
    kind: 'pdf' | 'photo' | 'audio';
    name: string | null;
    /** Bytes. */
    size: number | null;
    /** The download; null once expired. */
    href: string | null;
    /** The photo in the bubble or the voice message to play; null for PDFs and once expired. */
    src: string | null;
    /** Px, photos only. */
    width: number | null;
    height: number | null;
    /** Seconds, voice messages only. */
    duration?: number | null;
    /** ISO UTC: the file is deleted then (Message::ATTACHMENT_DAYS). */
    expiresAt: string | null;
    /** The file has been deleted: the text of the message stays. */
    expired: boolean;
};

/** The quote over a reply: the message it answers. */
export type ChatReply = {
    id: number;
    mine: boolean;
    /** The icon of a photo, a PDF, a voice message; null for text and deleted. */
    kind: 'pdf' | 'photo' | 'audio' | null;
    /** The text, "Foto", "Messaggio vocale", the PDF name or "Messaggio eliminato". */
    text: string;
};

/** A message of "Messaggi" (MessagesController::message). */
export type ChatMessage = {
    id: number;
    /** Sent by the logged-in person: on the right. */
    mine: boolean;
    body: string | null;
    attachment: ChatAttachment | null;
    /** Deleted for everyone: only the placeholder stays. */
    unsent?: boolean;
    /** "Modificato" (ISO UTC). */
    editedAt?: string | null;
    /** Mine, text, within Message::EDIT_MINUTES. */
    canEdit?: boolean;
    /** Mine, within Message::UNSEND_HOURS: "Elimina per tutti". */
    canUnsend?: boolean;
    replyTo?: ChatReply | null;
    /** ISO UTC. */
    at: string | null;
};

/** A row of the list: the other person and the last message. */
export type ChatConversation = {
    /** The trainer_clients record: the address of the conversation. */
    recordId: number;
    name: string;
    avatar: string | null;
    lastMessage: {
        mine: boolean;
        text: string;
        /** Only a file, without text: the icon before "Foto", "Messaggio vocale" or the name. */
        attachment: 'pdf' | 'photo' | 'audio' | null;
        /** Deleted for everyone: "Messaggio eliminato". */
        unsent?: boolean;
        at: string | null;
    } | null;
    /** New messages from the other person since the last visit. */
    unread: boolean;
    /** The client's "Messaggi" only: how many of them, the number on the row. */
    unreadCount?: number;
    /** The client's "Messaggi" only: what the trainer teaches, under the name. */
    subtitle?: string | null;
    /** "Fissa chat": on top of the list, for this user only. */
    pinned?: boolean;
};

/** The open conversation. */
export type ChatThread = {
    recordId: number;
    name: string;
    avatar: string | null;
    /** The trainer's public profile, or the client's card in "Clienti". */
    href: string;
    /** "Cliente" or "Il tuo personal trainer". */
    subtitle: string;
    messages: ChatMessage[];
    hasOlder: boolean;
    /** When the other person last opened it (ISO UTC): "Visto". */
    otherReadAt: string | null;
    /** When the other person last used the site (ISO UTC): "Online", "Ultimo accesso". */
    otherLastActiveAt: string | null;
    /** Server time (unix seconds): the first `since` of the poll. */
    now?: number;
};
