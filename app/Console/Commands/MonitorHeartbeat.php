<?php

namespace App\Console\Commands;

use App\Support\HealthCheck;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Process;
use Throwable;

/**
 * Every minute, from the server, to the uptime monitor (a Cloudflare Worker, see
 * docs/deploy.md "Monitoraggio"): "I'm alive, and this is how I am".
 *
 * The monitor can't ask the site itself: Cloudflare's Bot Fight Mode challenges its
 * requests, and the server answers only to Cloudflare. So the server writes instead;
 * when the heartbeats stop (server, PHP or cron down) the monitor raises the alarm.
 *
 * The page is asked through Nginx and PHP-FPM, like a visitor; if that fails the checks
 * run here, so the alert can tell "web server down" from "database down".
 */
class MonitorHeartbeat extends Command
{
    protected $signature = 'monitor:heartbeat';

    protected $description = 'Send the state of the site and its services to the uptime monitor';

    public function handle(HealthCheck $health): int
    {
        $url = config('services.monitor.heartbeat_url');
        $token = config('services.monitor.token');

        if (! is_string($url) || $url === '' || ! is_string($token) || $token === '') {
            $this->line('No MONITOR_HEARTBEAT_URL or MONITOR_TOKEN: nothing sent.');

            return self::SUCCESS;
        }

        $checks = $this->throughWebServer($token);
        $web = $checks === null ? HealthCheck::FAIL : HealthCheck::OK;
        $checks ??= $health->run();

        $heartbeat = [
            'version' => 1,
            'sent_at' => now()->toIso8601String(),
            'web' => $web,
            'checks' => $checks,
            'units' => $this->units(),
        ];

        try {
            Http::withToken($token)->acceptJson()->timeout(10)->connectTimeout(5)->retry(2, 2000, throw: false)
                ->post($url, $heartbeat)
                ->throw();
        } catch (Throwable $exception) {
            Log::warning('Heartbeat not delivered to the uptime monitor', ['error' => $exception::class]);
            $this->warn('Heartbeat not delivered.');

            return self::FAILURE;
        }

        $this->info('Heartbeat sent: '.HealthCheck::status($checks).($web === HealthCheck::OK ? '' : ', web server down').'.');

        return self::SUCCESS;
    }

    /**
     * /health asked to this machine's Nginx (as `deploy.yml` does after a deploy).
     *
     * @return array<string, string>|null the checks, or null when Nginx or PHP-FPM doesn't answer
     */
    private function throughWebServer(string $token): ?array
    {
        $address = (string) config('app.url');
        $host = (string) parse_url($address, PHP_URL_HOST);
        $port = parse_url($address, PHP_URL_SCHEME) === 'http' ? 80 : 443;

        try {
            $response = Http::withToken($token)->acceptJson()->timeout(10)->connectTimeout(3)
                // The certificate is Cloudflare's origin one, trusted only by Cloudflare; on
                // 127.0.0.1 the request never leaves the machine.
                ->withoutVerifying()
                ->withOptions(['curl' => [CURLOPT_RESOLVE => ["{$host}:{$port}:127.0.0.1"]]])
                ->get(rtrim($address, '/').'/health');
        } catch (Throwable) {
            return null;
        }

        $checks = $response->json('checks');

        // 503 with its checks is still an answer: the web server works, something behind it doesn't.
        return is_array($checks) && ($response->successful() || $response->status() === 503)
            ? array_map(fn ($result) => $result === HealthCheck::OK ? HealthCheck::OK : HealthCheck::FAIL, $checks)
            : null;
    }

    /**
     * The services of the machine (MONITOR_UNITS, e.g. nginx,php8.4-fpm,postgresql): active or not.
     *
     * @return array<string, string>
     */
    private function units(): array
    {
        $units = array_values(array_filter(array_map('trim', explode(',', (string) config('services.monitor.units')))));

        if ($units === []) {
            return [];
        }

        try {
            $lines = explode("\n", trim(Process::timeout(10)->run(['systemctl', 'is-active', ...$units])->output()));
        } catch (Throwable) {
            $lines = [];
        }

        $states = [];
        foreach ($units as $index => $unit) {
            $states[$unit] = ($lines[$index] ?? '') === 'active' ? HealthCheck::OK : HealthCheck::FAIL;
        }

        return $states;
    }
}
