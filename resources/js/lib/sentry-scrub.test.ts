import { describe, expect, it } from 'vite-plus/test';
import { scrubBreadcrumb, scrubEvent, scrubUrl } from '@/lib/sentry-scrub';

describe('scrubUrl', () => {
    it('removes the reset code and the email of a password reset link', () => {
        expect(
            scrubUrl(
                'https://miopersonal.it/reset-password/9f8e7d6c5b4a?email=giulia%40example.com',
            ),
        ).toBe(
            'https://miopersonal.it/reset-password/[Filtered]?email=[Filtered]',
        );
    });

    it('removes the codes of the email confirmation links', () => {
        expect(
            scrubUrl(
                '/email/verify/42/a1b2c3?expires=1700000000&signature=deadbeef',
            ),
        ).toBe(
            '/email/verify/[Filtered]/[Filtered]?expires=1700000000&signature=[Filtered]',
        );
        expect(
            scrubUrl(
                '/impostazioni/email/conferma/42/a1b2c3?signature=deadbeef',
            ),
        ).toBe(
            '/impostazioni/email/conferma/[Filtered]/[Filtered]?signature=[Filtered]',
        );
        expect(scrubUrl('/verify-email/42/a1b2c3')).toBe(
            '/verify-email/[Filtered]/[Filtered]',
        );
    });

    it('removes the code of an invitation and keeps what follows it', () => {
        expect(
            scrubUrl('/invito/AbCdEfGh12345678AbCdEfGh12345678/accedi'),
        ).toBe('/invito/[Filtered]/accedi');
    });

    it('removes the Google sign-in code and state', () => {
        expect(
            scrubUrl(
                '/auth/google/callback?state=xyz&code=4%2F0Ab&scope=email',
            ),
        ).toBe(
            '/auth/google/callback?state=[Filtered]&code=[Filtered]&scope=email',
        );
    });

    it('works on a query string alone, whatever the case of the name', () => {
        expect(scrubUrl('Email=giulia@example.com&page=2')).toBe(
            'Email=[Filtered]&page=2',
        );
    });

    it('leaves the other addresses as they are', () => {
        for (const url of [
            'https://miopersonal.it/trainer/giulia-rossi?giorno=2026-12-04',
            '/email/verify',
            '/prenotazioni/12/invito',
            '/area-trainer/clienti/3/invito-nascosto',
            '/cerca?q=pilates&new_email=x',
        ]) {
            expect(scrubUrl(url)).toBe(url);
        }
    });
});

describe('scrubEvent', () => {
    it('cleans the page, the previous page and the breadcrumbs of an error', () => {
        const event = scrubEvent({
            message: 'Cannot read properties of undefined',
            request: {
                url: 'https://miopersonal.it/reset-password/abc?email=giulia@example.com',
                headers: {
                    Referer: 'https://miopersonal.it/invito/AbCd1234',
                    'User-Agent': 'Mozilla/5.0',
                },
            },
            breadcrumbs: [
                {
                    category: 'navigation',
                    data: {
                        from: '/accedi',
                        to: '/reset-password/abc?email=giulia@example.com',
                    },
                },
                {
                    category: 'fetch',
                    data: {
                        method: 'POST',
                        url: '/reset-password',
                        status_code: 500,
                    },
                },
                { category: 'ui.click', message: 'button.mp-button' },
            ],
        });

        expect(event.message).toBe('Cannot read properties of undefined');
        expect(event.request).toEqual({
            url: 'https://miopersonal.it/reset-password/[Filtered]?email=[Filtered]',
            headers: {
                Referer: 'https://miopersonal.it/invito/[Filtered]',
                'User-Agent': 'Mozilla/5.0',
            },
        });
        expect(event.breadcrumbs).toEqual([
            {
                category: 'navigation',
                data: {
                    from: '/accedi',
                    to: '/reset-password/[Filtered]?email=[Filtered]',
                },
            },
            {
                category: 'fetch',
                data: {
                    method: 'POST',
                    url: '/reset-password',
                    status_code: 500,
                },
            },
            { category: 'ui.click', message: 'button.mp-button' },
        ]);
        expect(JSON.stringify(event)).not.toContain('giulia@example.com');
    });

    it('leaves an event without request and breadcrumbs as it is', () => {
        const event: { message: string; breadcrumbs?: [] } = {
            message: 'boom',
        };

        expect(scrubEvent(event)).toEqual({ message: 'boom' });
    });
});

describe('scrubBreadcrumb', () => {
    it('cleans a console message with an address in it', () => {
        expect(
            scrubBreadcrumb({
                category: 'console',
                message: 'GET /invito/AbCd1234 404',
            }),
        ).toEqual({
            category: 'console',
            message: 'GET /invito/[Filtered] 404',
        });
    });
});
