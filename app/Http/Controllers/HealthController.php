<?php

namespace App\Http\Controllers;

use App\Support\HealthCheck;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * /health: 200 when the site can serve its pages, 503 when the database or Redis is down.
 * Everyone sees only the status; the uptime monitor, with MONITOR_TOKEN as a Bearer
 * token, also sees which check failed (only names and ok/fail, see HealthCheck).
 *
 * Outside the web group (bootstrap/app.php): no session, cookie or visit counted, so it
 * still answers when Redis (the sessions) is down.
 */
class HealthController extends Controller
{
    public function __invoke(Request $request, HealthCheck $health): JsonResponse
    {
        $checks = $health->run();
        $status = HealthCheck::status($checks);

        $body = ['status' => $status];

        if ($this->fromMonitor($request)) {
            $body['checks'] = $checks;
        }

        return response()
            ->json($body, $status === 'fail' ? 503 : 200)
            ->header('Cache-Control', 'no-store');
    }

    private function fromMonitor(Request $request): bool
    {
        $token = config('services.monitor.token');

        return is_string($token) && $token !== ''
            && is_string($request->bearerToken())
            && hash_equals($token, $request->bearerToken());
    }
}
