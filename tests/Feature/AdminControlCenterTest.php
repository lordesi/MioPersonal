<?php

namespace Tests\Feature;

use App\Enums\AdminRole;
use App\Enums\BookingActor;
use App\Enums\BookingStatus;
use App\Enums\TrainerProfileStatus;
use App\Models\AdminActivity;
use App\Models\Booking;
use App\Models\City;
use App\Models\TrainerProfile;
use App\Models\User;
use App\Support\Admin\Period;
use App\Support\Admin\PlatformEvents;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

/**
 * Panoramica, Analisi, Finanze, Trainer, Prenotazioni and the JSON numbers
 * for a period, on a small marketplace whose numbers are known.
 *
 * Today is Friday 20 November 2026; "7 giorni" is 14–20 November, the period
 * before 7–13 November.
 */
class AdminControlCenterTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    private User $anna;

    private TrainerProfile $trainer;

    private City $city;

    protected function setUp(): void
    {
        parent::setUp();

        $this->travelTo(CarbonImmutable::parse('2026-11-20 12:00', 'Europe/Rome'));
        $rome = fn (string $moment) => CarbonImmutable::parse($moment, 'Europe/Rome');

        $this->admin = User::factory()->admin()->create(['created_at' => $rome('2026-11-18 09:00')]);
        // Signed up in the period, and the one before.
        $this->anna = User::factory()->create(['created_at' => $rome('2026-11-18 10:00')]);
        User::factory()->create(['created_at' => $rome('2026-11-10 10:00')]);

        $this->city = City::factory()->create(['name' => 'Milano']);
        $trainerUser = User::factory()->trainer()->create(['created_at' => $rome('2026-10-01 10:00')]);
        $this->trainer = TrainerProfile::factory()->approved()->inCity($this->city)->create([
            'user_id' => $trainerUser->id,
            'created_at' => $rome('2026-10-01 10:00'),
        ]);
        DB::table('user_activity_days')->insert(['user_id' => $trainerUser->id, 'day' => '2026-11-17', 'role' => 'trainer']);

        // An older session done by Anna: she books again (repeat), before the periods.
        $this->booking($rome('2026-10-30 09:00'), $rome('2026-11-01 10:00'), 4000, BookingStatus::Confirmed, confirmed: $rome('2026-10-30 10:00'));
        // Done in the period: 50 €.
        $this->booking($rome('2026-11-14 09:00'), $rome('2026-11-15 10:00'), 5000, BookingStatus::Confirmed, confirmed: $rome('2026-11-14 10:00'));
        // Confirmed, then cancelled: due in the period.
        $cancelled = $this->booking($rome('2026-11-16 09:00'), $rome('2026-11-19 10:00'), 4500, BookingStatus::Cancelled, confirmed: $rome('2026-11-16 10:00'));
        $cancelled->forceFill(['cancelled_at' => $rome('2026-11-17 10:00')])->save();
        // Still waiting for the trainer.
        $this->booking($rome('2026-11-19 09:00'), $rome('2026-11-25 10:00'), 4500, BookingStatus::Pending);

        // Two searches in Milano, one with no results; two people on the profile, five views.
        foreach ([3, 0] as $results) {
            DB::table('search_logs')->insert([
                'city_id' => $this->city->id, 'disciplines' => '[]', 'goals' => '[]', 'filters' => '[]',
                'results' => $results, 'role' => 'guest', 'kind' => 'trainer', 'created_at' => $rome('2026-11-18 08:00')->utc(),
            ]);
        }
        foreach (['a', 'b'] as $visitor) {
            DB::table('trainer_profile_visitors')->insert(['trainer_profile_id' => $this->trainer->id, 'day' => '2026-11-18', 'visitor' => str_repeat($visitor, 32)]);
        }
        DB::table('trainer_profile_views')->insert(['trainer_profile_id' => $this->trainer->id, 'day' => '2026-11-18', 'views' => 5]);
    }

    private function booking(CarbonImmutable $created, CarbonImmutable $start, int $price, BookingStatus $status, ?CarbonImmutable $confirmed = null): Booking
    {
        $booking = Booking::factory()->at($start)->create([
            'client_id' => $this->anna->id,
            'trainer_profile_id' => $this->trainer->id,
            'price_cents' => $price,
            'status' => $status,
            'confirmed_at' => $confirmed,
            'expires_at' => $status === BookingStatus::Pending ? $start : null,
        ]);
        $booking->forceFill(['created_at' => $created])->save();
        $booking->record('requested', $this->anna);
        $booking->events()->latest('id')->first()?->forceFill(['created_at' => $created])->save();

        if ($confirmed !== null) {
            $booking->record('confirmed', $this->trainer->user);
            $booking->events()->latest('id')->first()?->forceFill(['created_at' => $confirmed])->save();
        }

        return $booking;
    }

    public function test_the_overview_has_the_numbers_of_the_period_and_the_one_before()
    {
        $this->actingAs($this->admin)
            ->get(route('admin.overview', ['periodo' => '7g']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('admin/overview')
                ->where('metrics.period', ['key' => '7g', 'from' => '2026-11-14', 'to' => '2026-11-20', 'days' => 7, 'bucket' => 'day'])
                // Anna, the client of the 10th and the trainer; not the team.
                ->where('metrics.kpis.0.key', 'users')->where('metrics.kpis.0.value', 3)->where('metrics.kpis.0.previous', 2)
                ->where('metrics.kpis.1.key', 'newUsers')->where('metrics.kpis.1.value', 1)->where('metrics.kpis.1.previous', 1)
                ->where('metrics.kpis.2.key', 'activeTrainers')->where('metrics.kpis.2.value', 1)
                ->where('metrics.kpis.3.key', 'bookings')->where('metrics.kpis.3.value', 3)->where('metrics.kpis.3.previous', 0)
                ->where('metrics.kpis.4.key', 'completed')->where('metrics.kpis.4.value', 1)
                ->where('metrics.kpis.5.key', 'gmv')->where('metrics.kpis.5.value', 5000)
                ->where('metrics.kpis.6.key', 'revenue')->where('metrics.kpis.6.value', 0)
                // Two confirmed sessions due in the period, one cancelled.
                ->where('metrics.kpis.7.key', 'cancellationRate')->where('metrics.kpis.7.value', 0.5)->where('metrics.kpis.7.previous', null)
                ->has('metrics.charts.signups', 7)
                ->where('metrics.charts.signups.4', ['bucket' => '2026-11-18', 'value' => 1])
                ->where('metrics.charts.gmv.1', ['bucket' => '2026-11-15', 'value' => 5000])
                ->where('metrics.charts.trainers.6.value', 1)
                ->has('todo')
            );
    }

    public function test_the_period_can_be_custom_and_long_ones_go_by_week()
    {
        $this->actingAs($this->admin)
            ->get(route('admin.overview', ['periodo' => 'personalizzato', 'dal' => '2026-10-01', 'al' => '2026-11-30']))
            ->assertInertia(fn (Assert $page) => $page
                // Never past today.
                ->where('metrics.period.to', '2026-11-20')
                ->where('metrics.period.days', 51)
                ->where('metrics.kpis.4.value', 2)
            );

        $this->get(route('admin.overview', ['periodo' => 'personalizzato', 'dal' => '2026-01-01', 'al' => '2026-11-20']))
            ->assertInertia(fn (Assert $page) => $page->where('metrics.period.bucket', 'week'));
    }

    public function test_a_wrong_period_is_refused()
    {
        $this->actingAs($this->admin);

        $this->get(route('admin.overview', ['periodo' => '1000g']))->assertSessionHasErrors('periodo');
        $this->get(route('admin.overview', ['periodo' => 'personalizzato']))->assertSessionHasErrors(['dal', 'al']);
        $this->get(route('admin.overview', ['periodo' => 'personalizzato', 'dal' => '2026-11-10', 'al' => '2026-11-01']))->assertSessionHasErrors('al');
        $this->get(route('admin.overview', ['periodo' => 'personalizzato', 'dal' => "2026-11-01'; drop", 'al' => '2026-11-02']))->assertSessionHasErrors('dal');
    }

    public function test_the_events_are_read_from_the_tables_that_own_them()
    {
        $period = Period::fromRequest(Request::create('/', 'GET', ['periodo' => '7g']));

        $this->assertSame([
            PlatformEvents::USER_REGISTERED => 1,
            PlatformEvents::TRAINER_REGISTERED => 0,
            PlatformEvents::TRAINER_PROFILE_VIEWED => 5,
            PlatformEvents::TRAINER_SEARCH_PERFORMED => 2,
            PlatformEvents::BOOKING_REQUESTED => 3,
            PlatformEvents::BOOKING_CONFIRMED => 2,
            PlatformEvents::BOOKING_CANCELLED => 0,
            PlatformEvents::BOOKING_COMPLETED => 1,
        ], PlatformEvents::counts($period));

        Booking::query()->where('status', BookingStatus::Pending)->sole()->cancel(BookingActor::Client, $this->anna);
        $this->assertSame(1, PlatformEvents::count(PlatformEvents::BOOKING_CANCELLED, $period));
    }

    public function test_a_period_out_of_range_throws_a_validation_error()
    {
        $this->expectException(ValidationException::class);

        Period::fromRequest(Request::create('/', 'GET', ['periodo' => 'ieri']));
    }

    public function test_analytics_follow_the_funnel_the_conversion_and_the_trainers()
    {
        $this->actingAs($this->admin)
            ->get(route('admin.analytics', ['periodo' => '7g']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('admin/analytics')
                ->has('analytics.events', 8)
                ->where('analytics.funnel.0.count', 2)
                ->where('analytics.funnel.1.count', 2)
                ->where('analytics.funnel.2.count', 3)
                ->where('analytics.funnel.3.count', 2)
                ->where('analytics.funnel.4.count', 1)
                // Two people on the profiles, one client asked: 50 %.
                // The visitors are counted from the 18th, after the start of the period: to read with care.
                ->where('analytics.conversion', ['profileViews' => 5, 'uniqueVisitors' => 2, 'requesters' => 1, 'rate' => 0.5, 'trackedSince' => '2026-11-18', 'partial' => true])
                // Anna's session of the 15th is her second one.
                ->where('analytics.repeat', ['clients' => 1, 'repeat' => 1, 'rate' => 1])
                ->where('analytics.retention.rebooking.rate', null)
                ->has('analytics.trainers', 1)
                ->where('analytics.trainers.0.requests', 3)
                ->where('analytics.trainers.0.confirmed', 2)
                ->where('analytics.trainers.0.sessions', 1)
                ->where('analytics.trainers.0.gmvCents', 5000)
                ->where('analytics.trainers.0.visitors', 2)
                ->where('analytics.geography.0.city', 'Milano')
                ->where('analytics.geography.0.searches', 2)
                ->where('analytics.geography.0.emptySearches', 1)
                ->where('analytics.geography.0.requests', 3)
                ->where('analytics.acquisition.byRole.0', ['source' => 'Clienti', 'count' => 1])
            );
    }

    public function test_financials_show_the_gmv_and_a_real_zero_for_revenue()
    {
        $this->actingAs($this->admin)
            ->get(route('admin.financials', ['periodo' => '7g']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('admin/financials')
                ->where('financials.paymentsOnPlatform', false)
                ->where('financials.kpis.0.value', 5000)
                // Confirmed in the period: the session of the 15th and the cancelled one.
                ->where('financials.kpis.1.value', 9500)
                ->where('financials.kpis.2.value', 4500)
                ->where('financials.kpis.3.value', 5000)
                ->where('financials.kpis.4.key', 'revenue')->where('financials.kpis.4.value', 0)
                ->where('financials.kpis.5.value', 0)
                ->where('financials.kpis.6.value', 0)
                ->where('financials.topTrainers.0.gmvCents', 5000)
                ->has('financials.series', 7)
            );
    }

    public function test_the_trainers_page_filters_and_counts()
    {
        TrainerProfile::factory()->status(TrainerProfileStatus::Review)->create();
        $suspended = TrainerProfile::factory()->approved()->create();
        $suspended->user->forceFill(['suspended_at' => now()])->save();

        $this->actingAs($this->admin)
            ->get(route('admin.trainers'))
            ->assertInertia(fn (Assert $page) => $page
                ->component('admin/trainers')
                ->where('counts.tutti', 3)
                ->where('counts.verifica', 1)
                ->where('counts.sospesi', 1)
                ->has('trainers.rows', 3)
            );

        $this->get(route('admin.trainers', ['stato' => 'verifica']))
            ->assertInertia(fn (Assert $page) => $page->has('trainers.rows', 1)->where('trainers.rows.0.status', 'review'));

        $this->get(route('admin.trainers', ['cerca' => $this->trainer->user->email]))
            ->assertInertia(fn (Assert $page) => $page
                ->has('trainers.rows', 1)
                // The last 30 days: also the request of 30 October.
                ->where('trainers.rows.0.requests', 4)
                ->where('trainers.rows.0.sessions', 2)
                ->where('trainers.rows.0.visitors', 2)
            );

        $this->get(route('admin.trainers', ['stato' => 'tutti-quanti']))->assertSessionHasErrors('stato');
    }

    public function test_bookings_are_those_of_the_period_with_its_totals()
    {
        $this->actingAs($this->admin)
            ->get(route('admin.bookings', ['periodo' => '7g']))
            ->assertInertia(fn (Assert $page) => $page
                ->has('bookings', 3)
                ->where('summary.total', 3)
                ->where('summary.confirmed', 2)
                ->where('summary.cancelled', 1)
                ->where('summary.valueCents', 5000)
            );

        // "#id" finds a booking whenever it was made.
        $old = Booking::query()->oldest('id')->first();
        $this->get(route('admin.bookings', ['cerca' => $old->id, 'periodo' => '7g']))
            ->assertInertia(fn (Assert $page) => $page->has('bookings', 1)->where('bookings.0.id', $old->id));
    }

    public function test_the_audit_log_filters_by_kind_and_member()
    {
        $this->actingAs($this->admin);
        AdminActivity::log('user.suspended', $this->anna, 'Account sospeso: Anna');
        AdminActivity::log('review.hidden', null, 'Recensione nascosta');

        $this->get(route('admin.audit', ['azione' => 'user']))
            ->assertInertia(fn (Assert $page) => $page
                ->has('activity.rows', 1)
                ->where('activity.rows.0.action', 'user.suspended')
                ->where('kinds', ['review', 'user'])
            );

        $this->get(route('admin.audit', ['admin' => $this->anna->id]))
            ->assertInertia(fn (Assert $page) => $page->has('activity.rows', 0));

        $this->get(route('admin.audit', ['azione' => "user%' or 1=1"]))->assertSessionHasErrors('azione');
    }

    public function test_the_json_numbers_follow_the_same_permissions()
    {
        $this->actingAs(User::factory()->admin(AdminRole::Analyst)->create())
            ->getJson(route('admin.api.overview', ['periodo' => '7g']))
            ->assertOk()
            ->assertHeader('Cache-Control', 'no-store, private')
            ->assertJsonPath('data.kpis.5.value', 5000);

        $this->getJson(route('admin.api.financials', ['periodo' => '7g']))->assertOk()->assertJsonPath('data.paymentsOnPlatform', false);
        $this->getJson(route('admin.api.overview', ['periodo' => 'sempre']))->assertUnprocessable();

        $this->actingAs(User::factory()->admin(AdminRole::Support)->create())
            ->getJson(route('admin.api.financials'))
            ->assertForbidden();

        $this->actingAs($this->anna)->getJson(route('admin.api.overview'))->assertForbidden();
    }
}
