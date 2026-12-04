<?php

namespace App\Support;

use Illuminate\Database\QueryException;
use PDOException;
use Sentry\Breadcrumb;
use Sentry\Event;
use Sentry\EventHint;

/**
 * Before an error goes to Sentry (config/sentry.php, before_send): the values
 * of the database queries come out. A QueryException's message has the query
 * with its values filled in, and PostgreSQL adds them in the DETAIL ("Key
 * (email)=(giulia@example.com) already exists"): an email or a phone would
 * reach Sentry, against what the privacy policy says. What is left is enough
 * to debug: the SQLSTATE code and the query with its "?".
 *
 * The secret codes in the addresses come out too: a password reset link, an
 * email confirmation or an invitation work for whoever has the address, and
 * the address reaches Sentry with the request (its URL, query string and the
 * Referer of the previous page) and in the breadcrumbs. The same rules are in
 * resources/js/lib/sentry-scrub.ts for the browser.
 */
class SentryScrubber
{
    public const FILTERED = '[Filtered]';

    /** Paths that carry a code, with how many of the segments after them are secret. */
    private const SECRET_PATHS = [
        'reset-password' => 1,
        'email/verify' => 2,
        'verify-email' => 2,
        'impostazioni/email/conferma' => 2,
        'invito' => 1,
    ];

    /** Query parameters whose value is personal or a code. */
    private const SECRET_PARAMS = ['email', 'token', 'signature', 'code', 'state'];

    public static function beforeSend(Event $event, ?EventHint $hint = null): ?Event
    {
        $queries = [];

        for ($exception = $hint?->exception; $exception !== null; $exception = $exception->getPrevious()) {
            if ($exception instanceof QueryException) {
                $queries[] = $exception->getSql();
            }
        }

        foreach ($event->getExceptions() as $bag) {
            $type = $bag->getType();

            if (is_a($type, QueryException::class, true)) {
                $sql = $queries[0] ?? null;
                $bag->setValue(self::sqlState($bag->getValue()).($sql === null ? '' : " (SQL: {$sql})"));
            } elseif (is_a($type, PDOException::class, true)) {
                $bag->setValue(self::sqlState($bag->getValue()));
            }
        }

        // The same message logged as a breadcrumb (the log of the error).
        $event->setBreadcrumb(array_map(
            fn (Breadcrumb $breadcrumb) => str_contains((string) $breadcrumb->getMessage(), 'SQLSTATE[')
                ? $breadcrumb->withMessage(self::sqlState((string) $breadcrumb->getMessage()))
                : $breadcrumb,
            $event->getBreadcrumbs(),
        ));

        self::scrubAddresses($event);

        return $event;
    }

    /** The request's URL, query string and headers (Referer), and every breadcrumb. */
    private static function scrubAddresses(Event $event): void
    {
        $request = $event->getRequest();

        foreach (['url', 'query_string', 'headers'] as $key) {
            if (array_key_exists($key, $request)) {
                $request[$key] = self::scrubValue($request[$key]);
            }
        }

        $event->setRequest($request);

        $event->setBreadcrumb(array_map(function (Breadcrumb $breadcrumb) {
            $message = $breadcrumb->getMessage();

            if ($message !== null) {
                $breadcrumb = $breadcrumb->withMessage(self::scrubUrl($message));
            }

            foreach ($breadcrumb->getMetadata() as $name => $value) {
                $breadcrumb = $breadcrumb->withMetadata((string) $name, self::scrubValue($value));
            }

            return $breadcrumb;
        }, $event->getBreadcrumbs()));
    }

    /**
     * "/reset-password/abc?email=giulia@example.com" → "/reset-password/[Filtered]?email=[Filtered]".
     * Works on a whole address, a path, a query string ("email=…&page=2") or a
     * text that contains addresses; everything else is left as it is.
     */
    public static function scrubUrl(string $text): string
    {
        foreach (self::SECRET_PATHS as $prefix => $segments) {
            $text = (string) preg_replace_callback(
                '~(/'.preg_quote($prefix, '~').')((?:/[^/?#\s"\'<>]+){1,'.$segments.'})~',
                fn (array $match) => $match[1].str_repeat('/'.self::FILTERED, substr_count($match[2], '/')),
                $text,
            );
        }

        return (string) preg_replace(
            '/(^|[?&])('.implode('|', self::SECRET_PARAMS).')=[^&#\s"\'<>]*/i',
            '$1$2='.self::FILTERED,
            $text,
        );
    }

    /** Every text inside a value (headers, breadcrumb data…), at any depth. */
    private static function scrubValue(mixed $value): mixed
    {
        if (is_string($value)) {
            return self::scrubUrl($value);
        }

        if (is_array($value)) {
            return array_map(self::scrubValue(...), $value);
        }

        return $value;
    }

    /** "SQLSTATE[23505]: Unique violation: … Key (email)=(…)" → "SQLSTATE[23505] (details removed)". */
    public static function sqlState(string $message): string
    {
        return preg_match('/SQLSTATE\[(\w+)\]/', $message, $match) === 1
            ? "SQLSTATE[{$match[1]}] (details removed)"
            : 'Database error (details removed)';
    }
}
