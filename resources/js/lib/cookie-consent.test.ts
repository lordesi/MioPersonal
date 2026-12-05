import {
    afterEach,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from 'vite-plus/test';
import { cookieCatalog, cookieCategories } from '@/lib/cookie-catalog';
import { acceptAll, applyConsent, refuseAll } from '@/lib/cookie-consent';

type FakeScript = {
    src?: string;
    defer?: boolean;
    attributes: Record<string, string>;
    setAttribute: (name: string, value: string) => void;
};

// A stand-in page: only the <head> and its scripts.
let scripts: FakeScript[];
const reload = vi.fn();

beforeEach(() => {
    scripts = [];
    vi.stubGlobal('document', {
        querySelector: () =>
            scripts.find(
                (script) => 'data-mp-analytics' in script.attributes,
            ) ?? null,
        createElement: (): FakeScript => {
            const script: FakeScript = {
                attributes: {},
                setAttribute: (name, value) => {
                    script.attributes[name] = value;
                },
            };

            return script;
        },
        head: { appendChild: (script: FakeScript) => scripts.push(script) },
    });
    vi.stubGlobal('window', { location: { reload } });
});

afterEach(() => {
    vi.unstubAllGlobals();
    reload.mockReset();
});

describe('applyConsent', () => {
    it('loads nothing when the statistics are refused', () => {
        applyConsent(refuseAll, 'abc123');

        expect(scripts).toHaveLength(0);
        expect(reload).not.toHaveBeenCalled();
    });

    it('loads the Cloudflare beacon once, only with consent and a token', () => {
        applyConsent(acceptAll, null);
        expect(scripts).toHaveLength(0);

        applyConsent(acceptAll, 'abc123');
        applyConsent(acceptAll, 'abc123');

        expect(scripts).toHaveLength(1);
        expect(scripts[0].src).toBe(
            'https://static.cloudflareinsights.com/beacon.min.js',
        );
        expect(JSON.parse(scripts[0].attributes['data-cf-beacon'])).toEqual({
            token: 'abc123',
            spa: true,
        });
    });

    it('reloads the page to stop the beacon when the consent is withdrawn', () => {
        applyConsent(acceptAll, 'abc123');
        applyConsent(refuseAll, 'abc123');

        expect(reload).toHaveBeenCalledOnce();
    });
});

describe('the cookie catalog', () => {
    it('never accepts marketing on behalf of tools that do not exist', () => {
        expect(acceptAll.marketing).toBe(false);
    });

    it('puts every cookie in a category the banner shows', () => {
        const categories = cookieCategories.map((category) => category.id);

        for (const cookie of cookieCatalog) {
            expect(categories).toContain(cookie.category);
        }
    });
});
