<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Vite;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

class SecurityHeadersTest extends TestCase
{
    use RefreshDatabase;

    public function test_pages_cannot_be_framed_and_have_the_security_headers()
    {
        $this->get(route('home'))
            ->assertOk()
            ->assertHeader('X-Frame-Options', 'DENY')
            ->assertHeader('Content-Security-Policy', "frame-ancestors 'none'")
            ->assertHeader('X-Content-Type-Options', 'nosniff')
            ->assertHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
            ->assertHeader('Permissions-Policy', 'camera=(), microphone=(self), geolocation=(self), payment=(), usb=()')
            ->assertHeaderMissing('Strict-Transport-Security');
    }

    /** @return list<string> */
    private function policies(TestResponse $response): array
    {
        return array_values(array_filter($response->headers->all('Content-Security-Policy'), 'is_string'));
    }

    public function test_html_pages_enforce_the_full_content_security_policy()
    {
        $response = $this->get(route('home'))->assertOk();

        // Two headers, both applied by the browser: frame-ancestors as before, and the full policy.
        [$frames, $policy] = $this->policies($response);
        $this->assertSame("frame-ancestors 'none'", $frames);
        $response->assertHeaderMissing('Content-Security-Policy-Report-Only');

        // The nonce of this request, the one Vite puts on its script tags.
        $this->assertStringContainsString("script-src 'self' 'nonce-".Vite::cspNonce()."'", $policy);
        $this->assertStringContainsString("default-src 'self'", $policy);
        $this->assertStringContainsString("object-src 'none'", $policy);
        // The violations keep coming to the log.
        $this->assertStringContainsString('report-uri /csp-report', $policy);

        // A new nonce on every request.
        $this->assertNotSame($policy, $this->policies($this->get(route('home')))[1]);
    }

    public function test_csp_report_only_goes_back_to_reporting_without_blocking()
    {
        config(['app.csp_report_only' => true]);

        $response = $this->get(route('home'))->assertOk();

        $this->assertSame(["frame-ancestors 'none'"], $this->policies($response));
        $this->assertStringContainsString(
            'report-uri /csp-report',
            (string) $response->headers->get('Content-Security-Policy-Report-Only'),
        );
    }

    public function test_responses_that_are_not_html_have_only_the_frame_policy()
    {
        $response = $this->get(route('home'), ['X-Inertia' => 'true', 'X-Requested-With' => 'XMLHttpRequest'])
            ->assertHeaderMissing('Content-Security-Policy-Report-Only');

        $this->assertSame(["frame-ancestors 'none'"], $this->policies($response));
    }

    public function test_pages_of_logged_in_users_are_never_cached()
    {
        $this->assertStringNotContainsString('no-store', (string) $this->get(route('home'))->headers->get('Cache-Control'));

        $response = $this->actingAs(User::factory()->create())->get(route('home'));

        $this->assertStringContainsString('no-store', (string) $response->headers->get('Cache-Control'));
    }

    public function test_hsts_only_in_production_over_https()
    {
        $this->app->detectEnvironment(fn () => 'production');

        // A host of APP_URL: in production the others are refused (trustHosts).
        $this->get('https://'.parse_url(config()->string('app.url'), PHP_URL_HOST).'/')
            ->assertHeader('Strict-Transport-Security', 'max-age=31536000');
    }

    public function test_the_404_page_has_them_too()
    {
        $this->get('/pagina-che-non-esiste')
            ->assertNotFound()
            ->assertHeader('X-Frame-Options', 'DENY');
    }
}
