<?php

namespace Tests\Feature;

use App\Enums\UserRole;
use App\Models\CookieConsent;
use App\Models\TrainerProfile;
use App\Models\User;
use App\Support\Stats;
use Database\Seeders\CatalogSeeder;
use Database\Seeders\DemoTrainerSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

/**
 * The history collected for the team's numbers (App\Support\Stats).
 */
class StatsTest extends TestCase
{
    use RefreshDatabase;

    private const BROWSER = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0';

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed([CatalogSeeder::class, DemoTrainerSeeder::class]);
        $this->withHeader('User-Agent', self::BROWSER);
        // A browser that accepted "Statistiche" on the cookie banner.
        $this->withCookie(CookieConsent::COOKIE, self::consentCookie(analytics: true));
    }

    private static function consentCookie(bool $analytics): string
    {
        return (string) json_encode([
            'id' => '0b6c1c2e-8f3a-4d1e-9a51-6f1f2a3b4c5d',
            'version' => CookieConsent::POLICY_VERSION,
            'analytics' => $analytics,
            'marketing' => false,
        ]);
    }

    public function test_a_guest_without_the_consent_to_statistics_gets_no_cookie_and_is_not_counted()
    {
        $profile = TrainerProfile::where('slug', 'marco-bianchi')->firstOrFail();

        // No choice yet, then "Rifiuta tutti".
        foreach ([null, self::consentCookie(analytics: false)] as $consent) {
            $this->defaultCookies = $consent === null ? [] : [CookieConsent::COOKIE => $consent];

            $this->get(route('trainers.show', 'marco-bianchi'))->assertCookieMissing(Stats::VISITOR_COOKIE);
        }

        $this->assertSame(0, DB::table('trainer_profile_visitors')->where('trainer_profile_id', $profile->id)->count());

        // A signed-in user is counted with the account, without cookies.
        $this->actingAs(User::factory()->create())->get(route('trainers.show', 'marco-bianchi'))
            ->assertCookieMissing(Stats::VISITOR_COOKIE);
        $this->assertSame(1, DB::table('trainer_profile_visitors')->where('trainer_profile_id', $profile->id)->count());
    }

    public function test_each_day_of_activity_is_saved_once_with_the_role()
    {
        $client = User::factory()->create(['last_active_at' => null]);

        $this->actingAs($client)->get(route('client.home'));
        $this->actingAs($client->refresh())->get(route('client.favorites'));

        $this->assertSame(1, DB::table('user_activity_days')->where('user_id', $client->id)->count());
        $this->assertSame('client', DB::table('user_activity_days')->where('user_id', $client->id)->value('role'));

        // The next day, a new row, even a few minutes after the last activity.
        $this->travelTo(now('Europe/Rome')->endOfDay()->subMinute());
        $this->actingAs($client)->get(route('client.home'));
        $this->travel(2)->minutes();
        $this->actingAs($client->refresh())->get(route('client.home'));

        // Today (already there) and tomorrow.
        $this->assertSame(2, DB::table('user_activity_days')->where('user_id', $client->id)->count());
    }

    public function test_a_search_is_saved_without_the_user()
    {
        $client = User::factory()->create();

        $this->actingAs($client)->get(route('trainers.search', ['milano', 'disciplina' => 'pilates', 'prezzo' => 'fino-35']));

        $log = DB::table('search_logs')->sole();
        $this->assertSame('client', $log->role);
        $this->assertSame(['pilates'], json_decode($log->disciplines, true));
        $this->assertSame(['prezzo'], json_decode($log->filters, true));
        // Sara Colombo, online only, 30 €.
        $this->assertSame(1, (int) $log->results);
        $this->assertNotNull($log->city_id);
        $this->assertObjectNotHasProperty('user_id', $log);
    }

    public function test_bots_and_prefetch_are_not_searches()
    {
        $this->withHeader('User-Agent', 'Mozilla/5.0 (compatible; Googlebot/2.1)')->get(route('trainers.search'));
        $this->withHeaders(['User-Agent' => self::BROWSER, 'Purpose' => 'prefetch'])->get(route('trainers.search'));

        $this->assertSame(0, DB::table('search_logs')->count());

        $this->withHeaders(['User-Agent' => self::BROWSER, 'Purpose' => ''])->get(route('trainers.search'));
        $log = DB::table('search_logs')->sole();
        $this->assertSame('guest', $log->role);
        $this->assertSame(9, (int) $log->results);
    }

    public function test_a_prefetched_search_counts_only_once_it_is_shown()
    {
        $prefetch = $this->withHeaders(['Purpose' => 'prefetch'])
            ->get(route('trainers.search', ['milano', 'disciplina' => 'pilates']));

        // Hovering a link is not a search…
        $this->assertSame(0, DB::table('search_logs')->count());
        $token = $prefetch->viewData('page')['props']['pendingVisit'];
        $this->assertIsString($token);

        // …the page shown from the cache is, once.
        $this->withHeaders(['Purpose' => ''])->post(route('stats.pending-visit'), ['token' => $token])->assertNoContent();
        $this->post(route('stats.pending-visit'), ['token' => $token])->assertNoContent();

        $log = DB::table('search_logs')->sole();
        $this->assertSame(['pilates'], json_decode($log->disciplines, true));
        // The results of the prefetch: the pilates trainers of Milano.
        $this->assertSame(3, (int) $log->results);
        $this->assertSame('guest', $log->role);
    }

    public function test_a_prefetched_profile_counts_once_it_is_shown()
    {
        $profile = TrainerProfile::query()->published()->firstOrFail();

        $prefetch = $this->withHeaders(['Purpose' => 'prefetch'])->get(route('trainers.show', $profile->slug));
        $token = $prefetch->viewData('page')['props']['pendingVisit'];
        // The prefetch already gives the browser its cookie…
        $cookie = $prefetch->getCookie(Stats::VISITOR_COOKIE)?->getValue();
        $this->assertIsString($cookie);

        $this->assertSame(0, DB::table('trainer_profile_visitors')->count());

        $this->withHeaders(['Purpose' => ''])->post(route('stats.pending-visit'), ['token' => $token]);
        $this->assertSame(1, DB::table('trainer_profile_visitors')->where('trainer_profile_id', $profile->id)->count());

        // …so opening the profile again later is the same person.
        $this->withCookie(Stats::VISITOR_COOKIE, $cookie)->get(route('trainers.show', $profile->slug));
        $this->assertSame(1, DB::table('trainer_profile_visitors')->where('trainer_profile_id', $profile->id)->count());
    }

    public function test_pages_opened_normally_carry_no_token()
    {
        $this->assertArrayNotHasKey('pendingVisit', $this->get(route('trainers.search'))->viewData('page')['props']);
    }

    public function test_a_token_of_another_visitor_an_old_one_or_a_fake_one_is_not_counted()
    {
        $token = fn () => $this->withHeaders(['Purpose' => 'prefetch'])
            ->get(route('trainers.search'))
            ->viewData('page')['props']['pendingVisit'];

        // Made for a guest, sent by a signed-in client.
        $guestToken = $token();
        $this->actingAs(User::factory()->create())->withHeaders(['Purpose' => ''])
            ->post(route('stats.pending-visit'), ['token' => $guestToken]);
        $this->app['auth']->forgetGuards();

        // Shown too late.
        $this->flushHeaders();
        $this->withHeader('User-Agent', self::BROWSER);
        $oldToken = $token();
        $this->travel(16)->minutes();
        $this->withHeaders(['Purpose' => ''])->post(route('stats.pending-visit'), ['token' => $oldToken]);

        $this->post(route('stats.pending-visit'), ['token' => 'not-a-token'])->assertNoContent();

        $this->assertSame(0, DB::table('search_logs')->count());
    }

    public function test_pages_keep_only_the_channel_of_the_visit_in_the_session()
    {
        $this->withHeader('Referer', 'https://www.google.it/')->get(route('home'))
            ->assertCookieMissing('mp_vid')
            ->assertSessionHas(Stats::ACQUISITION_KEY.'.source', 'google');
        // The first page of the session decides.
        $this->withHeader('Referer', 'https://l.instagram.com/')->get(route('trainers.search'))
            ->assertSessionHas(Stats::ACQUISITION_KEY.'.source', 'google');

        // The visits are Cloudflare's: nothing saved here, the old tables are gone.
        $this->assertFalse(Schema::hasTable('visitor_days'));
        $this->assertFalse(Schema::hasTable('visit_days'));
        $this->assertSame(0, DB::table('page_view_days')->count());
    }

    public function test_bots_get_no_channel_in_the_session()
    {
        $this->withHeader('User-Agent', 'Googlebot/2.1')->get(route('home'))
            ->assertSessionMissing(Stats::ACQUISITION_KEY);
    }

    public function test_the_cloudflare_beacon_is_never_in_the_html_only_its_token_for_the_consent()
    {
        $this->get(route('home'))
            ->assertDontSee('cloudflareinsights', false)
            ->assertInertia(fn (Assert $page) => $page->where('cloudflareAnalyticsToken', null));

        config(['services.cloudflare.analytics_token' => 'abc123']);

        // Loaded by the browser (lib/cookie-consent.ts) only after "Statistiche" is accepted.
        $this->get(route('home'))
            ->assertDontSee('beacon.min.js', false)
            ->assertInertia(fn (Assert $page) => $page->where('cloudflareAnalyticsToken', 'abc123'));
    }

    public function test_stats_reset_empties_the_history()
    {
        $this->get(route('trainers.search'));
        $this->assertSame(1, DB::table('search_logs')->count());

        $this->artisan('stats:reset')->expectsConfirmation('Delete all the visits, page views, searches, profile views and activity days collected so far?', 'yes')->assertSuccessful();

        foreach (Stats::HISTORY_TABLES as $table) {
            $this->assertSame(0, DB::table($table)->count(), $table);
        }
    }

    public function test_campaign_links_and_other_sites_give_the_channel()
    {
        $channel = fn (string $url, ?string $referer = null) => Stats::acquisition(
            Request::create($url, 'GET', server: array_filter(['HTTP_REFERER' => $referer, 'HTTP_HOST' => 'miopersonal.test'])),
        );

        $this->assertSame('instagram', $channel('/?utm_source=Instagram&utm_medium=bio&utm_campaign=lancio')['source']);
        $this->assertSame('lancio', $channel('/?utm_source=instagram&utm_campaign=Lancio')['campaign']);
        $this->assertSame('instagram', $channel('/', 'https://l.instagram.com/?u=x')['source']);
        $this->assertSame('x', $channel('/', 'https://t.co/abc')['source']);
        $this->assertSame('box.com', $channel('/', 'https://www.box.com/')['source']);
        // A link inside the site: not a channel.
        $this->assertSame('direct', $channel('/', 'https://miopersonal.test/personal-trainer')['source']);
        $this->assertSame('direct', $channel('/trainer/marco-bianchi')['source']);
        $this->assertSame('/trainer/marco-bianchi', $channel('/trainer/marco-bianchi')['landing']);

        // The same names for Cloudflare's referrers.
        $this->assertSame('google', Stats::channel('www.google.it'));
        $this->assertSame('direct', Stats::channel(''));
    }

    public function test_a_new_user_keeps_the_channel_of_the_visit()
    {
        $this->get(route('home', ['utm_source' => 'instagram', 'utm_campaign' => 'lancio']));

        $this->post(route('register.store'), [
            'first_name' => 'Anna',
            'last_name' => 'Neri',
            'username' => 'anna-neri',
            'email' => 'anna.neri@example.com',
            'phone' => '347 521 8846',
            'password' => 'Password1',
            'terms' => '1',
        ])->assertSessionHasNoErrors();

        $user = User::where('email', 'anna.neri@example.com')->firstOrFail();
        $this->assertSame('instagram', $user->acquisition['source'] ?? null);
        $this->assertSame('lancio', $user->acquisition['campaign'] ?? null);
    }

    public function test_a_guest_opening_a_profile_again_counts_once_a_day()
    {
        $profile = TrainerProfile::where('slug', 'marco-bianchi')->firstOrFail();

        $first = $this->get(route('trainers.show', 'marco-bianchi'));
        $cookie = $first->getCookie(Stats::VISITOR_COOKIE)?->getValue();
        $this->assertIsString($cookie);

        // The same browser again: the same person, no new row.
        $this->withCookie(Stats::VISITOR_COOKIE, $cookie)->get(route('trainers.show', 'marco-bianchi'));
        $this->assertSame(1, DB::table('trainer_profile_visitors')->where('trainer_profile_id', $profile->id)->count());

        // Another browser (no cookie yet, statistics accepted) is another person.
        $this->defaultCookies = [CookieConsent::COOKIE => self::consentCookie(analytics: true)];
        $this->get(route('trainers.show', 'marco-bianchi'));
        $this->assertSame(2, DB::table('trainer_profile_visitors')->where('trainer_profile_id', $profile->id)->count());

        // The next day, the first browser again: a row for the day, still one person in the period.
        $this->travel(1)->days();
        $this->withCookie(Stats::VISITOR_COOKIE, $cookie)->get(route('trainers.show', 'marco-bianchi'));
        $this->assertSame(3, DB::table('trainer_profile_visitors')->where('trainer_profile_id', $profile->id)->count());
        $this->assertSame(2, Stats::uniqueVisitors('trainer_profile_visitors', $profile->id, now()->subDays(7)->toDateString(), now()->toDateString()));
    }

    public function test_a_signed_in_user_is_the_same_person_on_any_device()
    {
        $profile = TrainerProfile::where('slug', 'marco-bianchi')->firstOrFail();
        $client = User::factory()->create();

        $this->actingAs($client)->withCookie(Stats::VISITOR_COOKIE, str_repeat('a', 32))->get(route('trainers.show', 'marco-bianchi'));
        $this->actingAs($client)->withCookie(Stats::VISITOR_COOKIE, str_repeat('b', 32))->get(route('trainers.show', 'marco-bianchi'));

        $row = DB::table('trainer_profile_visitors')->where('trainer_profile_id', $profile->id)->sole();
        // A hash: neither the user id nor the cookie are saved.
        $this->assertMatchesRegularExpression('/^[0-9a-f]{32}$/', $row->visitor);
    }

    public function test_the_trainer_and_the_team_are_not_visitors()
    {
        $profile = TrainerProfile::where('slug', 'marco-bianchi')->firstOrFail();

        $this->actingAs($profile->user)->get(route('trainers.show', 'marco-bianchi'));
        $this->actingAs(User::factory()->create(['role' => UserRole::Admin]))->get(route('trainers.show', 'marco-bianchi'));
        $this->withHeader('User-Agent', 'Mozilla/5.0 (compatible; Googlebot/2.1)')->get(route('trainers.show', 'marco-bianchi'));

        $this->assertSame(0, DB::table('trainer_profile_visitors')->count());
    }

    public function test_old_profile_visitors_are_pruned()
    {
        $profile = TrainerProfile::where('slug', 'marco-bianchi')->firstOrFail();
        $row = fn (string $day, string $visitor) => ['trainer_profile_id' => $profile->id, 'day' => $day, 'visitor' => str_repeat($visitor, 32)];
        DB::table('trainer_profile_visitors')->insert([
            $row(now()->subMonths(Stats::VISITORS_RETENTION_MONTHS)->subDay()->toDateString(), 'a'),
            $row(now()->subMonths(Stats::VISITORS_RETENTION_MONTHS - 1)->toDateString(), 'b'),
        ]);

        $this->artisan('stats:prune-visitors')->assertSuccessful();

        $this->assertSame([str_repeat('b', 32)], DB::table('trainer_profile_visitors')->pluck('visitor')->all());
    }
}
