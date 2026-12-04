<?php

namespace App\Support;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Redis;
use Throwable;

/**
 * Whether the site can serve its pages: the checks behind /health (HealthController) and
 * the heartbeat sent to the uptime monitor every minute (`monitor:heartbeat`).
 *
 * Each check gives only a word: no error message, host or query ever leaves (the reason
 * goes to the log). An essential check that fails makes the site "fail" (HTTP 503); the
 * others only make it "degraded" (HTTP 200): pages still open, something needs a look.
 */
class HealthCheck
{
    public const OK = 'ok';

    public const FAIL = 'fail';

    /** A queued job (emails, push, calendars) still waiting after this long: the worker is stuck. */
    public const QUEUE_LATE_SECONDS = 600;

    /** Free disk space under this share: uploads and logs will soon fail. */
    public const DISK_MIN_FREE = 0.10;

    /** Without these no page opens. */
    public const ESSENTIAL = ['database', 'redis'];

    /**
     * @return array<string, string> check => ok|fail, essential ones first
     */
    public function run(): array
    {
        $checks = ['database' => $this->attempt('database', fn () => DB::select('select 1') !== [])];

        // The sessions and the cache (and so every page) live on Redis in production.
        $redis = $this->redisConnections();
        if ($redis !== []) {
            $checks['redis'] = $this->attempt('redis', function () use ($redis) {
                foreach ($redis as $connection) {
                    Redis::connection($connection)->ping();
                }

                return true;
            });
        }

        if (config('queue.default') === 'database' && $checks['database'] === self::OK) {
            $checks['queue'] = $this->attempt('queue', fn () => ! DB::table(config('queue.connections.database.table', 'jobs'))
                ->where('available_at', '<', now()->subSeconds(self::QUEUE_LATE_SECONDS)->getTimestamp())
                ->whereNull('reserved_at')
                ->exists());
        }

        if (config('inertia.ssr.enabled')) {
            $checks['ssr'] = $this->attempt('ssr', fn () => Http::timeout(2)->connectTimeout(1)
                ->get(rtrim((string) config('inertia.ssr.url'), '/').'/health')
                ->successful());
        }

        $checks['disk'] = $this->attempt('disk', function () {
            $total = @disk_total_space(storage_path());
            $free = @disk_free_space(storage_path());

            return $total !== false && $free !== false && $total > 0 && $free / $total >= self::DISK_MIN_FREE;
        });

        return $checks;
    }

    /**
     * ok when every essential check passes and the rest too; degraded when only a
     * non-essential one fails; fail when an essential one does.
     *
     * @param  array<string, string>  $checks
     */
    public static function status(array $checks): string
    {
        $failed = array_keys(array_filter($checks, fn (string $result) => $result !== self::OK));

        if (array_intersect($failed, self::ESSENTIAL) !== []) {
            return 'fail';
        }

        return $failed === [] ? 'ok' : 'degraded';
    }

    /**
     * @return list<string> the Redis connections the site depends on
     */
    private function redisConnections(): array
    {
        $connections = [];

        if (config('session.driver') === 'redis') {
            $connections[] = config('session.connection') ?: 'default';
        }

        if (config('cache.default') === 'redis') {
            $connections[] = config('cache.stores.redis.connection', 'cache');
        }

        return array_values(array_unique($connections));
    }

    /** @param  callable(): bool  $check */
    private function attempt(string $name, callable $check): string
    {
        try {
            if ($check()) {
                return self::OK;
            }

            Log::warning('Health check failed', ['check' => $name]);
        } catch (Throwable $exception) {
            // Only the kind of error: its message may carry hosts or credentials.
            Log::warning('Health check failed', ['check' => $name, 'error' => $exception::class]);
        }

        return self::FAIL;
    }
}
