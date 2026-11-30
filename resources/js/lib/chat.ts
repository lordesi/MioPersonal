import { xsrfToken } from '@/lib/notifications';
import { forgetKeptPages } from '@/lib/prefetch';
import {
    clear,
    destroy,
    older,
    pin,
    poll,
    store,
    typing,
    update,
} from '@/routes/messages';
import type { ChatMessage } from '@/types';

/** How often the open conversation asks for new messages. */
export const POLL_MS = 3000;

/** How often the list on the left is refreshed. */
export const LIST_POLL_MS = 20000;

/** As in Message::BODY_MAX, ATTACHMENT_MAX_KB, PHOTO_MAX_KB, AUDIO_MAX_SECONDS and ATTACHMENT_DAYS. */
export const BODY_MAX = 2000;
export const ATTACHMENT_MAX_BYTES = 10 * 1024 * 1024;
export const PHOTO_MAX_BYTES = 10 * 1024 * 1024;
export const AUDIO_MAX_SECONDS = 300;
export const ATTACHMENT_DAYS = 10;

/** Photos chosen at once, at most: each one is sent as its own message. */
export const PHOTOS_AT_ONCE = 6;

/** Same sender within these minutes: one group of bubbles. */
const GROUP_MS = 5 * 60 * 1000;

const headers = {
    Accept: 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
};

/** The first validation message of a 422, or a generic one. */
export class ChatError extends Error {}

async function json<T>(response: Response): Promise<T> {
    if (response.ok) {
        return response.json();
    }

    if (response.status === 422) {
        const data = (await response.json()) as {
            errors?: Record<string, string[]>;
        };
        const first = Object.values(data.errors ?? {})[0]?.[0];

        throw new ChatError(first ?? 'Controlla il messaggio e riprova.');
    }

    if (response.status === 429) {
        throw new ChatError(
            'Stai scrivendo troppo in fretta: riprova tra poco.',
        );
    }

    throw new ChatError('Non siamo riusciti a inviare. Riprova tra poco.');
}

export type PollResult = {
    messages: ChatMessage[];
    /** Already on the screen, edited or deleted since the last poll. */
    changed: ChatMessage[];
    /** Server time (unix seconds): the next `since`. */
    now: number | null;
    otherReadAt: string | null;
    /** "Sta scrivendo…". */
    otherTyping: boolean;
};

/** The messages after `after`, oldest first, when the other person last read and whether they are typing. */
export async function fetchNewMessages(
    recordId: number,
    after: number,
    since: number | null = null,
): Promise<PollResult> {
    const response = await fetch(
        poll.url(recordId, {
            query: {
                after: String(after),
                ...(since !== null && { since: String(since) }),
            },
        }),
        { credentials: 'same-origin', headers },
    );
    const data = await json<{
        messages: ChatMessage[];
        changed?: ChatMessage[];
        now?: number;
        otherReadAt?: string | null;
        otherTyping?: boolean;
    }>(response);

    return {
        messages: data.messages,
        changed: data.changed ?? [],
        now: data.now ?? null,
        otherReadAt: data.otherReadAt ?? null,
        otherTyping: data.otherTyping === true,
    };
}

/** The page before `before`, oldest first. */
export async function fetchOlderMessages(
    recordId: number,
    before: number,
): Promise<{ messages: ChatMessage[]; hasOlder: boolean }> {
    const response = await fetch(
        older.url(recordId, { query: { before: String(before) } }),
        { credentials: 'same-origin', headers },
    );

    return json(response);
}

/** Text, and a PDF or a photo (one per message); or a voice message alone. */
export async function sendMessage(
    recordId: number,
    body: string,
    files: {
        pdf?: File | null;
        photo?: File | null;
        audio?: { file: File; duration: number } | null;
    } = {},
    replyTo: number | null = null,
): Promise<ChatMessage> {
    const form = new FormData();

    if (replyTo !== null) {
        form.append('reply_to', String(replyTo));
    }

    if (body.trim() !== '') {
        form.append('body', body.trim());
    }

    if (files.pdf) {
        form.append('attachment', files.pdf);
    }

    if (files.photo) {
        form.append('photo', files.photo);
    }

    if (files.audio) {
        form.append('audio', files.audio.file);
        form.append('duration', String(files.audio.duration));
    }

    const response = await fetch(store.url(recordId), {
        method: 'POST',
        credentials: 'same-origin',
        headers: { ...headers, 'X-XSRF-TOKEN': xsrfToken() },
        body: form,
    });
    const data = await json<{ message: ChatMessage }>(response);
    // The kept pages show the chats as before this message.
    forgetKeptPages();

    return data.message;
}

async function send<T>(url: string, method: string, body?: unknown) {
    const response = await fetch(url, {
        method,
        credentials: 'same-origin',
        headers: {
            ...headers,
            'Content-Type': 'application/json',
            'X-XSRF-TOKEN': xsrfToken(),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
    });

    if (response.status === 403 || response.status === 404) {
        throw new ChatError(
            'Non è più possibile: il messaggio è troppo vecchio o non c’è più.',
        );
    }

    const data =
        response.status === 204 ? null : await json<{ message: T }>(response);

    if (!response.ok) {
        throw new ChatError('Non siamo riusciti. Riprova tra poco.');
    }

    // The kept pages show the chats as before.
    forgetKeptPages();

    return data?.message ?? null;
}

/** "Modifica": the new text of one's own message. */
export async function editMessage(
    recordId: number,
    messageId: number,
    body: string,
): Promise<ChatMessage> {
    return (await send<ChatMessage>(
        update.url({ record: recordId, message: messageId }),
        'PATCH',
        { body: body.trim() },
    )) as ChatMessage;
}

/** "Elimina per tutti" (the placeholder back) or "Elimina per me" (null). */
export async function deleteMessage(
    recordId: number,
    messageId: number,
    per: 'tutti' | 'me',
): Promise<ChatMessage | null> {
    return send<ChatMessage>(
        destroy.url(
            { record: recordId, message: messageId },
            { query: { per } },
        ),
        'DELETE',
    );
}

/** "Elimina chat": empty for this user only. */
export async function clearConversation(recordId: number): Promise<void> {
    await send(clear.url(recordId), 'POST');
}

/** "Fissa chat" / "Togli dai fissati": on top of the list, for this user only. */
export async function pinConversation(
    recordId: number,
    pinned: boolean,
): Promise<void> {
    await send(pin.url(recordId), 'POST', { pinned });
}

/** Replaces the messages that changed (edited, deleted), by id. */
export function applyChanges(
    current: ChatMessage[],
    changed: ChatMessage[],
): ChatMessage[] {
    if (changed.length === 0) {
        return current;
    }

    const byId = new Map(changed.map((message) => [message.id, message]));

    return current.map((message) => byId.get(message.id) ?? message);
}

/** "Foto", "Messaggio vocale", the PDF name or the text: the quote of a reply. */
export function messagePreview(message: ChatMessage): string {
    if (message.unsent) {
        return 'Messaggio eliminato';
    }

    if (message.body) {
        return message.body;
    }

    if (message.attachment?.kind === 'photo') {
        return 'Foto';
    }

    if (message.attachment?.kind === 'audio') {
        return 'Messaggio vocale';
    }

    return message.attachment?.name ?? '';
}

/** Adds the new messages once each, in order of id. */
export function mergeMessages(
    current: ChatMessage[],
    incoming: ChatMessage[],
): ChatMessage[] {
    const known = new Set(current.map((message) => message.id));
    const fresh = incoming.filter((message) => !known.has(message.id));

    if (fresh.length === 0) {
        return current;
    }

    return [...current, ...fresh].sort((a, b) => a.id - b.id);
}

/** The next message is from the same person, a few minutes later: same group. */
export function sameGroup(
    message: ChatMessage,
    next: ChatMessage | undefined,
): boolean {
    if (next === undefined || next.mine !== message.mine) {
        return false;
    }

    if (message.at === null || next.at === null) {
        return true;
    }

    return (
        new Date(next.at).getTime() - new Date(message.at).getTime() <
            GROUP_MS && dayKey(message.at) === dayKey(next.at)
    );
}

/** "12/11/2026" in Rome: the day separators. */
export function dayKey(iso: string): string {
    return new Date(iso).toLocaleDateString('it-IT', {
        timeZone: 'Europe/Rome',
    });
}

/** Whole days left before the file is deleted (0 = today). */
export function daysLeft(expiresAt: string, now = Date.now()): number {
    return Math.max(
        0,
        Math.floor((new Date(expiresAt).getTime() - now) / 86400000),
    );
}

/** "Disponibile ancora 3 giorni", "Disponibile fino a domani", "Scade oggi". */
export function expiryLabel(expiresAt: string, now = Date.now()): string {
    const days = daysLeft(expiresAt, now);

    if (days === 0) {
        return 'Scade oggi';
    }

    if (days === 1) {
        return 'Disponibile fino a domani';
    }

    return `Disponibile ancora ${days} giorni`;
}

/** The text split in plain parts and links (http/https/www only). */
export function linkify(
    text: string,
): Array<{ text: string; href: string | null }> {
    const parts: Array<{ text: string; href: string | null }> = [];
    const pattern = /\b((?:https?:\/\/|www\.)[^\s<]+[^\s<.,;:!?)\]'"])/gi;
    let last = 0;

    for (const match of text.matchAll(pattern)) {
        const index = match.index ?? 0;

        if (index > last) {
            parts.push({ text: text.slice(last, index), href: null });
        }

        const url = match[0];
        parts.push({
            text: url,
            href: url.toLowerCase().startsWith('www.') ? `https://${url}` : url,
        });
        last = index + url.length;
    }

    if (last < text.length) {
        parts.push({ text: text.slice(last), href: null });
    }

    return parts;
}

/** 245 KB, 1,2 MB */
export function formatFileSize(bytes: number | null): string {
    if (bytes === null) {
        return '';
    }

    if (bytes < 1024 * 1024) {
        return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    }

    return `${(bytes / 1024 / 1024).toLocaleString('it-IT', { maximumFractionDigits: 1 })} MB`;
}

/** "0:07", "1:25": the length of a voice message. */
export function formatDuration(seconds: number): string {
    const whole = Math.max(0, Math.floor(seconds));

    return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

/** "Sta scrivendo…": tell the other side at most this often while typing. */
export const TYPING_EVERY_MS = 4000;

/** "Sta scrivendo…": fire and forget, a failed call only hides the dots. */
export function sendTyping(recordId: number): void {
    void fetch(typing.url(recordId), {
        method: 'POST',
        credentials: 'same-origin',
        headers: { ...headers, 'X-XSRF-TOKEN': xsrfToken() },
    }).catch(() => {});
}
