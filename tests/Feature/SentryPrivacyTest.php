<?php

namespace Tests\Feature;

use Illuminate\Contracts\Http\Kernel as HttpKernelContract;
use Illuminate\Foundation\Http\Kernel as HttpKernel;
use Illuminate\Support\Facades\Route;
use RuntimeException;
use Sentry\Event;
use Sentry\ExceptionDataBag;
use Sentry\Laravel\Http\SetRequestMiddleware;
use Sentry\Options;
use Sentry\SentrySdk;
use Sentry\Serializer\PayloadSerializer;
use Sentry\State\HubInterface;
use Sentry\Transport\Result;
use Sentry\Transport\ResultStatus;
use Sentry\Transport\TransportInterface;
use Tests\TestCase;

/**
 * What really leaves the server when a page fails: Sentry runs with the
 * configuration of config/sentry.php, but its events stay in the test.
 */
class SentryPrivacyTest extends TestCase
{
    /** @var object{sent: list<Event>} */
    private object $transport;

    private const DSN = 'https://public@o0.ingest.sentry.io/0';

    protected function setUp(): void
    {
        parent::setUp();

        $this->transport = new class implements TransportInterface
        {
            /** @var list<Event> */
            public array $sent = [];

            public function send(Event $event): Result
            {
                $this->sent[] = $event;

                return new Result(ResultStatus::success(), $event);
            }

            public function close(?int $timeout = null): Result
            {
                return new Result(ResultStatus::success());
            }
        };

        config([
            'sentry.dsn' => self::DSN,
            'sentry.transport' => $this->transport,
        ]);
        $this->app->forgetInstance(HubInterface::class);
        $this->app->make(HubInterface::class);

        // On the server, with a DSN, Sentry adds this middleware when the app
        // starts: it hands Sentry the request. The tests start without a DSN.
        $kernel = $this->app->make(HttpKernelContract::class);
        $this->assertInstanceOf(HttpKernel::class, $kernel);
        $kernel->pushMiddleware(SetRequestMiddleware::class);
    }

    protected function tearDown(): void
    {
        SentrySdk::init();

        parent::tearDown();
    }

    public function test_the_fields_of_a_form_never_reach_sentry()
    {
        Route::post('_test/modulo', fn () => throw new RuntimeException('The form could not be saved.'));

        $form = [
            'name' => 'Giulia Rossi',
            'email' => 'giulia@example.com',
            'notes' => 'Ernia del disco L5',
        ];

        // A browser always sends the length of the form, and Sentry reads the
        // body only when it is there.
        $this->withHeader('Content-Length', (string) strlen(http_build_query($form)))
            ->post('_test/modulo', $form)
            ->assertServerError();

        $event = $this->sentEvent();
        $this->assertSame(url('_test/modulo'), $event->getRequest()['url']);
        $this->assertArrayNotHasKey('data', $event->getRequest());

        $payload = $this->payload($event);
        $this->assertStringContainsString('The form could not be saved.', $payload);
        foreach (['Giulia Rossi', 'giulia@example.com', 'Ernia del disco'] as $field) {
            $this->assertStringNotContainsString($field, $payload);
        }
    }

    public function test_the_reset_code_and_the_email_in_the_address_never_reach_sentry()
    {
        $token = str_repeat('a1b2c3d4', 8);
        Route::get('reset-password/{token}', fn () => throw new RuntimeException('The page could not be shown.'));

        $this->withHeader('Referer', url("reset-password/{$token}").'?email=giulia%40example.com')
            ->get("reset-password/{$token}?email=giulia%40example.com")
            ->assertServerError();

        $event = $this->sentEvent();
        $request = $event->getRequest();
        $this->assertSame(url('reset-password/[Filtered]').'?email=[Filtered]', $request['url']);
        $this->assertSame('email=[Filtered]', $request['query_string']);

        $payload = $this->payload($event);
        $this->assertStringContainsString('The page could not be shown.', $payload);
        foreach ([$token, 'giulia%40example.com', 'giulia@example.com'] as $secret) {
            $this->assertStringNotContainsString($secret, $payload);
        }
    }

    private function sentEvent(): Event
    {
        $this->assertCount(1, $this->transport->sent);

        return $this->transport->sent[0];
    }

    /**
     * The JSON that would go to Sentry, without the stack traces: in a test the
     * request starts from the test itself, so the stack has its call with the
     * form and the address as arguments, and the lines of this file around it.
     * On the server the stack starts from the web server and has neither.
     */
    private function payload(Event $event): string
    {
        $event = clone $event;
        $event->setExceptions(array_map(
            fn (ExceptionDataBag $bag) => new ExceptionDataBag(new RuntimeException($bag->getValue())),
            $event->getExceptions(),
        ));

        return (new PayloadSerializer(new Options))->serialize($event);
    }
}
