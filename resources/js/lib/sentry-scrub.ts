/**
 * Before an error goes to Sentry (lib/sentry-client.ts: beforeSend and
 * beforeBreadcrumb): the secret codes in the addresses come out. A password
 * reset link, an email confirmation or an invitation work for whoever has the
 * address, and the address reaches Sentry in many places: the page, the
 * previous page (Referer), the navigations and the requests in the
 * breadcrumbs. The same rules are in App\Support\SentryScrubber for the server.
 */

export const FILTERED = '[Filtered]';

/** Paths that carry a code, with how many of the segments after them are secret. */
const SECRET_PATHS: [prefix: string, segments: number][] = [
    ['reset-password', 1],
    ['email/verify', 2],
    ['verify-email', 2],
    ['impostazioni/email/conferma', 2],
    ['invito', 1],
];

/** Query parameters whose value is personal or a code. */
const SECRET_PARAMS = ['email', 'token', 'signature', 'code', 'state'];

const pathPatterns = SECRET_PATHS.map(
    ([prefix, segments]) =>
        new RegExp(`(/${prefix})((?:/[^/?#\\s"'<>]+){1,${segments}})`, 'g'),
);

const paramPattern = new RegExp(
    `(^|[?&])(${SECRET_PARAMS.join('|')})=[^&#\\s"'<>]*`,
    'gi',
);

/**
 * "/reset-password/abc?email=giulia@example.com" → "/reset-password/[Filtered]?email=[Filtered]".
 * Works on a whole address, a path, a query string ("email=…&page=2") or a text
 * that contains addresses; everything else is left as it is.
 */
export function scrubUrl(text: string): string {
    let scrubbed = text;

    for (const pattern of pathPatterns) {
        scrubbed = scrubbed.replace(
            pattern,
            (_, prefix: string, rest: string) =>
                prefix + `/${FILTERED}`.repeat(rest.split('/').length - 1),
        );
    }

    return scrubbed.replace(paramPattern, `$1$2=${FILTERED}`);
}

/** Every text inside a value (breadcrumb data, headers…), at any depth. */
function scrubValue<T>(value: T): T {
    if (typeof value === 'string') {
        return scrubUrl(value) as T;
    }

    if (Array.isArray(value)) {
        return value.map(scrubValue) as T;
    }

    if (value !== null && typeof value === 'object') {
        return Object.fromEntries(
            Object.entries(value).map(([key, item]) => [key, scrubValue(item)]),
        ) as T;
    }

    return value;
}

interface BreadcrumbLike {
    message?: string;
    data?: Record<string, unknown>;
}

interface EventLike {
    request?: {
        url?: string;
        query_string?: unknown;
        headers?: Record<string, string>;
    };
    breadcrumbs?: BreadcrumbLike[];
}

/** beforeBreadcrumb: navigations ("from", "to"), fetch/xhr ("url"), console messages. */
export function scrubBreadcrumb<T extends BreadcrumbLike>(breadcrumb: T): T {
    return {
        ...breadcrumb,
        ...(breadcrumb.message === undefined
            ? {}
            : { message: scrubUrl(breadcrumb.message) }),
        ...(breadcrumb.data === undefined
            ? {}
            : { data: scrubValue(breadcrumb.data) }),
    };
}

/** beforeSend: the page address, its query string, the Referer and the breadcrumbs. */
export function scrubEvent<T extends EventLike>(event: T): T {
    const { request, breadcrumbs } = event;

    return {
        ...event,
        ...(request === undefined
            ? {}
            : {
                  request: {
                      ...request,
                      ...(request.url === undefined
                          ? {}
                          : { url: scrubUrl(request.url) }),
                      ...(request.query_string === undefined
                          ? {}
                          : { query_string: scrubValue(request.query_string) }),
                      ...(request.headers === undefined
                          ? {}
                          : { headers: scrubValue(request.headers) }),
                  },
              }),
        ...(breadcrumbs === undefined
            ? {}
            : { breadcrumbs: breadcrumbs.map(scrubBreadcrumb) }),
    };
}
