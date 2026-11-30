import { describe, expect, it } from 'vite-plus/test';
import { applyChanges, formatDuration, messagePreview } from '@/lib/chat';
import type { ChatMessage } from '@/types';

describe('formatDuration', () => {
    it('shows minutes and seconds, like the voice messages', () => {
        expect(formatDuration(0)).toBe('0:00');
        expect(formatDuration(7)).toBe('0:07');
        expect(formatDuration(59.9)).toBe('0:59');
        expect(formatDuration(85)).toBe('1:25');
        expect(formatDuration(300)).toBe('5:00');
    });

    it('never goes below zero', () => {
        expect(formatDuration(-3)).toBe('0:00');
    });
});

const message = (
    id: number,
    extra: Partial<ChatMessage> = {},
): ChatMessage => ({
    id,
    mine: false,
    body: `Messaggio ${id}`,
    attachment: null,
    at: null,
    ...extra,
});

describe('applyChanges', () => {
    it('replaces the edited and deleted messages in place', () => {
        const current = [message(1), message(2), message(3)];
        const next = applyChanges(current, [
            message(2, {
                body: 'Modificato',
                editedAt: '2026-12-01T10:00:00Z',
            }),
            message(3, { body: null, unsent: true }),
        ]);

        expect(next.map((item) => item.id)).toEqual([1, 2, 3]);
        expect(next[1].body).toBe('Modificato');
        expect(next[2].unsent).toBe(true);
    });

    it('ignores messages not on the screen and keeps the list without changes', () => {
        const current = [message(1)];

        expect(applyChanges(current, [])).toBe(current);
        expect(applyChanges(current, [message(9)])).toEqual(current);
    });
});

describe('messagePreview', () => {
    it('gives the text, or what the file is', () => {
        expect(messagePreview(message(1))).toBe('Messaggio 1');
        expect(
            messagePreview(
                message(2, {
                    body: null,
                    attachment: {
                        kind: 'photo',
                        name: null,
                        size: null,
                        href: null,
                        src: null,
                        width: null,
                        height: null,
                        expiresAt: null,
                        expired: false,
                    },
                }),
            ),
        ).toBe('Foto');
        expect(messagePreview(message(3, { body: null, unsent: true }))).toBe(
            'Messaggio eliminato',
        );
    });
});
