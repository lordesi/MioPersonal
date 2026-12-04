<?php

namespace Tests\Feature;

use Illuminate\Console\Scheduling\Event;
use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Process;
use Illuminate\Support\Facades\Redis;
use Tests\TestCase;

/** /health and the heartbeat to the uptime monitor (docs/deploy.md "Monitoraggio"). */
class HealthTest extends TestCase
{
    use RefreshDatabase;

    private const TOKEN = 'monitor-test-token';

    private const HEARTBEAT_URL = 'https://monitor.example.workers.dev/heartbeat';

    protected function setUp(): void
    {
        parent::setUp();

        config([
            'services.monitor.token' => self::TOKEN,
            'services.monitor.heartbeat_url' => self::HEARTBEAT_URL,
            'services.monitor.units' => '',
            'app.url' => 'https://miopersonal.it',
        ]);
    }

    public function test_everyone_sees_only_the_status()
    {
        $this->getJson('/health')
            ->assertOk()
            ->assertExactJson(['status' => 'ok'])
            ->assertHeader('Cache-Control', 'no-store, private');
    }

    public function test_the_monitor_sees_each_check_with_its_token()
    {
        $this->withToken(self::TOKEN)->getJson('/health')
            ->assertOk()
            ->assertExactJson(['status' => 'ok', 'checks' => ['database' => 'ok', 'disk' => 'ok']]);
    }

    public function test_a_wrong_token_sees_only_the_status()
    {
        $this->withToken('wrong')->getJson('/health')->assertOk()->assertExactJson(['status' => 'ok']);

        config(['services.monitor.token' => '']);
        $this->withToken('')->getJson('/health')->assertExactJson(['status' => 'ok']);
    }

    public function test_the_database_down_is_a_503_without_details()
    {
        // sqlite or pgsql, depending on the CI job.
        $testConnection = config('database.default');

        config([
            'database.connections.unreachable' => ['driver' => 'sqlite', 'database' => '/missing/dir/none.sqlite', 'prefix' => ''],
            'database.default' => 'unreachable',
        ]);
        DB::purge('unreachable');

        try {
            $response = $this->withToken(self::TOKEN)->getJson('/health');
        } finally {
            // Back to the test database, which RefreshDatabase rolls back.
            config(['database.default' => $testConnection]);
        }

        $response->assertStatus(503)->assertJsonPath('status', 'fail')->assertJsonPath('checks.database', 'fail');
        $this->assertStringNotContainsString('sqlite', $response->getContent());
        $this->assertStringNotContainsString('missing', $response->getContent());
    }

    public function test_redis_down_is_a_503_when_the_sessions_live_there()
    {
        config(['session.driver' => 'redis']);
        Redis::shouldReceive('connection')->andThrow(new \RuntimeException('Connection refused 10.0.0.5:6379'));

        $response = $this->withToken(self::TOKEN)->getJson('/health');

        $response->assertStatus(503)->assertJsonPath('checks.redis', 'fail');
        $this->assertStringNotContainsString('10.0.0.5', $response->getContent());
    }

    public function test_a_stuck_queue_is_degraded_not_down()
    {
        DB::table('jobs')->insert([
            'queue' => 'default',
            'payload' => '{}',
            'attempts' => 0,
            'available_at' => now()->subMinutes(30)->getTimestamp(),
            'created_at' => now()->subMinutes(30)->getTimestamp(),
        ]);
        config(['queue.default' => 'database']);

        $this->withToken(self::TOKEN)->getJson('/health')
            ->assertOk()
            ->assertJsonPath('status', 'degraded')
            ->assertJsonPath('checks.queue', 'fail');
    }

    public function test_the_ssr_server_down_is_degraded()
    {
        config(['inertia.ssr.enabled' => true]);
        Http::fake(['127.0.0.1:13714/*' => Http::failedConnection()]);

        $this->withToken(self::TOKEN)->getJson('/health')
            ->assertOk()
            ->assertJsonPath('status', 'degraded')
            ->assertJsonPath('checks.ssr', 'fail');
    }

    public function test_the_heartbeat_carries_the_checks_read_through_the_web_server()
    {
        config(['services.monitor.units' => 'nginx, php8.4-fpm']);
        // Any command: on Linux it is quoted ('systemctl' 'is-active' …), on Windows it is not.
        Process::fake(['*' => Process::result("active\nfailed\n")]);
        Http::fake([
            'miopersonal.it/health' => Http::response(['status' => 'ok', 'checks' => ['database' => 'ok', 'redis' => 'ok']]),
            self::HEARTBEAT_URL => Http::response(['ok' => true]),
        ]);

        $this->artisan('monitor:heartbeat')->assertSuccessful();

        Http::assertSent(fn (Request $request) => $request->url() === 'https://miopersonal.it/health'
            && $request->hasHeader('Authorization', 'Bearer '.self::TOKEN));
        Http::assertSent(fn (Request $request) => $request->url() === self::HEARTBEAT_URL
            && $request->method() === 'POST'
            && $request->hasHeader('Authorization', 'Bearer '.self::TOKEN)
            && $request['web'] === 'ok'
            && $request['checks'] === ['database' => 'ok', 'redis' => 'ok']
            && $request['units'] === ['nginx' => 'ok', 'php8.4-fpm' => 'fail']);
        Process::assertRan(fn ($process) => str_contains(implode(' ', (array) $process->command), 'is-active'));
    }

    public function test_without_the_web_server_the_heartbeat_runs_the_checks_itself()
    {
        Http::fake([
            'miopersonal.it/health' => Http::response('Bad Gateway', 502),
            self::HEARTBEAT_URL => Http::response(['ok' => true]),
        ]);

        $this->artisan('monitor:heartbeat')->assertSuccessful();

        Http::assertSent(fn (Request $request) => $request->url() === self::HEARTBEAT_URL
            && $request['web'] === 'fail'
            && $request['checks']['database'] === 'ok');
    }

    public function test_the_database_down_behind_a_working_web_server_is_still_reported()
    {
        Http::fake([
            'miopersonal.it/health' => Http::response(['status' => 'fail', 'checks' => ['database' => 'fail', 'redis' => 'ok']], 503),
            self::HEARTBEAT_URL => Http::response(['ok' => true]),
        ]);

        $this->artisan('monitor:heartbeat')->assertSuccessful();

        Http::assertSent(fn (Request $request) => $request->url() === self::HEARTBEAT_URL
            && $request['web'] === 'ok'
            && $request['checks']['database'] === 'fail');
    }

    public function test_nothing_leaves_without_the_monitor_address()
    {
        config(['services.monitor.heartbeat_url' => null]);
        Http::fake();

        $this->artisan('monitor:heartbeat')->assertSuccessful();

        Http::assertNothingSent();
    }

    public function test_a_monitor_that_does_not_answer_is_a_failure_of_the_command()
    {
        Http::fake([
            'miopersonal.it/health' => Http::response(['status' => 'ok', 'checks' => ['database' => 'ok']]),
            self::HEARTBEAT_URL => Http::response('nope', 500),
        ]);

        $this->artisan('monitor:heartbeat')->assertFailed();
    }

    public function test_the_heartbeat_leaves_every_minute_on_the_server_only()
    {
        $events = collect(app(Schedule::class)->events())
            ->filter(fn (Event $event) => str_contains((string) $event->command, 'monitor:heartbeat'));

        $this->assertCount(1, $events);
        $heartbeat = $events->first();
        $this->assertSame('* * * * *', $heartbeat->expression);
        $this->assertSame(['production'], $heartbeat->environments);
        $this->assertTrue($heartbeat->withoutOverlapping);
        $this->assertTrue($heartbeat->runInBackground);
    }
}
