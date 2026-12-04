<?php

namespace Tests\Unit;

use App\Support\SentryScrubber;
use Illuminate\Database\QueryException;
use PDOException;
use PHPUnit\Framework\TestCase;
use Sentry\Breadcrumb;
use Sentry\Event;
use Sentry\EventHint;
use Sentry\ExceptionDataBag;

class SentryScrubberTest extends TestCase
{
    public function test_the_values_of_a_failed_query_never_reach_sentry()
    {
        $pdo = new PDOException('SQLSTATE[23505]: Unique violation: 7 ERROR: duplicate key value DETAIL: Key (email)=(giulia@example.com) already exists.');
        $query = new QueryException('pgsql', 'insert into "users" ("email") values (?)', ['giulia@example.com'], $pdo);

        $event = Event::createEvent();
        $event->setExceptions([new ExceptionDataBag($query), new ExceptionDataBag($pdo)]);
        $event->setBreadcrumb([
            new Breadcrumb(Breadcrumb::LEVEL_ERROR, Breadcrumb::TYPE_DEFAULT, 'log.error', $query->getMessage()),
            new Breadcrumb(Breadcrumb::LEVEL_INFO, Breadcrumb::TYPE_DEFAULT, 'log.info', 'Booking confirmed'),
        ]);

        $scrubbed = SentryScrubber::beforeSend($event, EventHint::fromArray(['exception' => $query]));

        $this->assertNotNull($scrubbed);
        [$queryBag, $pdoBag] = $scrubbed->getExceptions();
        $this->assertSame('SQLSTATE[23505] (details removed) (SQL: insert into "users" ("email") values (?))', $queryBag->getValue());
        $this->assertSame('SQLSTATE[23505] (details removed)', $pdoBag->getValue());

        [$error, $info] = $scrubbed->getBreadcrumbs();
        $this->assertStringNotContainsString('giulia@example.com', (string) $error->getMessage());
        $this->assertSame('Booking confirmed', $info->getMessage());
    }

    public function test_the_secret_codes_in_the_addresses_never_reach_sentry()
    {
        $event = Event::createEvent();
        $event->setRequest([
            'url' => 'https://miopersonal.it/impostazioni/email/conferma/42/a1b2c3?expires=1700000000&signature=deadbeef',
            'method' => 'GET',
            'query_string' => 'expires=1700000000&signature=deadbeef',
            'headers' => ['referer' => ['https://miopersonal.it/invito/AbCd1234/accedi'], 'user-agent' => ['Mozilla/5.0']],
        ]);
        $event->setBreadcrumb([
            new Breadcrumb(Breadcrumb::LEVEL_INFO, Breadcrumb::TYPE_HTTP, 'http', null, ['url' => 'https://oauth2.googleapis.com/token?code=4/0Ab&state=xyz']),
            new Breadcrumb(Breadcrumb::LEVEL_INFO, Breadcrumb::TYPE_DEFAULT, 'log.info', 'Link opened: /email/verify/42/a1b2c3'),
        ]);

        $scrubbed = SentryScrubber::beforeSend($event);

        $this->assertSame([
            'url' => 'https://miopersonal.it/impostazioni/email/conferma/[Filtered]/[Filtered]?expires=1700000000&signature=[Filtered]',
            'method' => 'GET',
            'query_string' => 'expires=1700000000&signature=[Filtered]',
            'headers' => ['referer' => ['https://miopersonal.it/invito/[Filtered]/accedi'], 'user-agent' => ['Mozilla/5.0']],
        ], $scrubbed?->getRequest());

        [$http, $log] = $scrubbed->getBreadcrumbs();
        $this->assertSame('https://oauth2.googleapis.com/token?code=[Filtered]&state=[Filtered]', $http->getMetadata()['url']);
        $this->assertSame('Link opened: /email/verify/[Filtered]/[Filtered]', $log->getMessage());
    }

    public function test_the_other_addresses_are_left_as_they_are()
    {
        foreach ([
            'https://miopersonal.it/trainer/giulia-rossi?giorno=2026-12-04',
            '/email/verify',
            '/prenotazioni/12/invito',
            '/area-trainer/clienti/3/invito-nascosto',
            '/cerca?q=pilates&new_email=x',
        ] as $url) {
            $this->assertSame($url, SentryScrubber::scrubUrl($url));
        }
    }

    public function test_other_errors_are_left_as_they_are()
    {
        $exception = new \RuntimeException('The photo could not be stored.');
        $event = Event::createEvent();
        $event->setExceptions([new ExceptionDataBag($exception)]);

        $scrubbed = SentryScrubber::beforeSend($event, EventHint::fromArray(['exception' => $exception]));

        $this->assertSame('The photo could not be stored.', $scrubbed?->getExceptions()[0]->getValue());
    }
}
