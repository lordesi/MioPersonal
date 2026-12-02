<?php

namespace Tests\Feature;

use App\Models\Booking;
use App\Models\TrainerDayOverride;
use App\Models\TrainerProfile;
use App\Support\TrainerSlots;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** Free slots from the weekly hours (Rome time), notice, pause and bookings. */
class TrainerSlotsTest extends TestCase
{
    use RefreshDatabase;

    /** @param  list<array{int, string, string}>  $ranges  weekday, from, to */
    private function profile(array $ranges, array $attributes = []): TrainerProfile
    {
        $profile = TrainerProfile::factory()->approved()->create(['notice_hours' => 2, ...$attributes]);

        foreach ($ranges as [$weekday, $from, $to]) {
            $profile->workingHours()->create(['weekday' => $weekday, 'starts_at' => $from, 'ends_at' => $to]);
        }

        // refresh(): the defaults of the table (e.g. booking_window_days = 60).
        return $profile->refresh()->load('workingHours');
    }

    public function test_slots_follow_the_hours_and_the_notice()
    {
        // Monday 12 October 2026, 17:30 in Rome.
        $now = CarbonImmutable::parse('2026-10-12 17:30', 'Europe/Rome');
        $profile = $this->profile([[1, '18:00', '21:00'], [2, '07:00', '09:00']]);

        $days = TrainerSlots::days($profile, 2, $now);

        // 18:00 and 19:00 are less than 2 hours away; 20:00 is the last start (ends at 21).
        $this->assertSame('2026-10-12', $days[0]['date']);
        $this->assertSame([['start' => '2026-10-12T18:00:00Z', 'maxMinutes' => 60]], $days[0]['slots']);
        // Tuesday 7 and 8 (Rome, summer time = UTC+2): at 7 two hours fit (the factory offers 1 and 2 hours).
        $this->assertSame([
            ['start' => '2026-10-13T05:00:00Z', 'maxMinutes' => 120],
            ['start' => '2026-10-13T06:00:00Z', 'maxMinutes' => 60],
        ], $days[1]['slots']);

        $this->assertSame('2026-10-12T18:00:00Z', TrainerSlots::next($profile, $now)?->utc()->format('Y-m-d\TH:i:s\Z'));
    }

    public function test_a_range_on_the_half_hour_starts_every_hour_from_its_start()
    {
        // Monday 12 October 2026, 06:00 in Rome; Tuesday 07:30–10:00.
        $now = CarbonImmutable::parse('2026-10-12 06:00', 'Europe/Rome');
        $profile = $this->profile([[2, '07:30', '10:00']]);

        $days = TrainerSlots::days($profile, 2, $now);

        // 07:30 (2 hours fit), 08:30 (1:30, up to the longest of 2 hours), 09:30 only 30 minutes: no session fits.
        $this->assertSame([
            ['start' => '2026-10-13T05:30:00Z', 'maxMinutes' => 120],
            ['start' => '2026-10-13T06:30:00Z', 'maxMinutes' => 90],
        ], $days[1]['slots']);
    }

    public function test_the_days_saved_with_whole_hours_are_still_read()
    {
        $now = CarbonImmutable::parse('2026-10-12 06:00', 'Europe/Rome');
        $profile = $this->profile([[2, '18:00', '21:00']]);
        // Saved before the half hours: start hours.
        TrainerDayOverride::query()->insert([
            'trainer_profile_id' => $profile->id,
            'date' => '2026-10-13',
            'hours' => json_encode([7, 8]),
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $days = TrainerSlots::days($profile->fresh()->load('workingHours'), 2, $now);

        $this->assertSame([
            ['start' => '2026-10-13T05:00:00Z', 'maxMinutes' => 120],
            ['start' => '2026-10-13T06:00:00Z', 'maxMinutes' => 60],
        ], $days[1]['slots']);
    }

    public function test_the_same_hour_after_the_clocks_change()
    {
        // Sunday 25 October 2026 the clocks go back: 18:00 in Rome is 17:00 UTC from then on.
        $now = CarbonImmutable::parse('2026-10-24 08:00', 'Europe/Rome');
        $profile = $this->profile([[6, '18:00', '19:00'], [1, '18:00', '19:00']]);

        $days = TrainerSlots::days($profile, 3, $now);

        $this->assertSame('2026-10-24T16:00:00Z', $days[0]['slots'][0]['start']);
        $this->assertSame([], $days[1]['slots']);
        $this->assertSame('2026-10-26T17:00:00Z', $days[2]['slots'][0]['start']);
    }

    public function test_half_hours_and_the_longest_duration()
    {
        $now = CarbonImmutable::parse('2026-10-12 08:00', 'Europe/Rome');
        // 30 minutes and 1 hour and a half; Monday 18–20, Tuesday 18–19.
        $profile = $this->profile([[1, '18:00', '20:00'], [2, '18:00', '19:00']], ['session_minutes' => [30, 90]]);

        $days = TrainerSlots::days($profile, 2, $now);

        // At 18:00 two hours are free, but the longest session is 90 minutes; at 19:00 only 30 fits.
        $this->assertSame([90, 60], array_column($days[0]['slots'], 'maxMinutes'));
        $this->assertSame([60], array_column($days[1]['slots'], 'maxMinutes'));
    }

    public function test_a_start_without_room_for_the_shortest_session_is_not_a_slot()
    {
        $now = CarbonImmutable::parse('2026-10-12 08:00', 'Europe/Rome');
        $profile = $this->profile([[1, '18:00', '19:00'], [1, '20:00', '22:00']], ['session_minutes' => [90, 180]]);

        $days = TrainerSlots::days($profile, 1, $now);

        // 18:00 has one free hour: no 90-minute session fits. 20:00 has two.
        $this->assertSame([['start' => '2026-10-12T18:00:00Z', 'maxMinutes' => 120]], $days[0]['slots']);
    }

    public function test_a_pause_and_two_hour_sessions_only()
    {
        $now = CarbonImmutable::parse('2026-10-12 08:00', 'Europe/Rome');
        $profile = $this->profile([[1, '10:00', '13:00'], [2, '10:00', '13:00']], [
            'session_minutes' => [120],
            // Dates are saved in UTC.
            'paused_until' => CarbonImmutable::parse('2026-10-13 00:00', 'Europe/Rome')->utc(),
        ]);

        $days = TrainerSlots::days($profile, 2, $now);

        // Monday is paused; on Tuesday 12:00 can't start a 2-hour session (ends at 13).
        $this->assertSame([], $days[0]['slots']);
        $this->assertSame(['2026-10-13T08:00:00Z', '2026-10-13T09:00:00Z'], array_column($days[1]['slots'], 'start'));
    }

    public function test_a_booking_takes_its_hours()
    {
        $now = CarbonImmutable::parse('2026-10-12 08:00', 'Europe/Rome');
        $profile = $this->profile([[1, '18:00', '21:00']]);
        Booking::factory()->for($profile)->confirmed()->at(CarbonImmutable::parse('2026-10-12 19:00', 'Europe/Rome'))->create();

        $days = TrainerSlots::days($profile, 1, $now);

        // 19:00 is taken; 18:00 must end when the booking starts.
        $this->assertSame([
            ['start' => '2026-10-12T16:00:00Z', 'maxMinutes' => 60],
            ['start' => '2026-10-12T18:00:00Z', 'maxMinutes' => 60],
        ], $days[0]['slots']);
    }

    public function test_sessions_one_after_the_other()
    {
        $now = CarbonImmutable::parse('2026-10-12 08:00', 'Europe/Rome');
        $profile = $this->profile([[1, '18:00', '21:00']], ['session_minutes' => [30, 60]]);
        // 19:00–20:00: no break after it, the next session can start at 20:00.
        Booking::factory()->for($profile)->confirmed()->at(CarbonImmutable::parse('2026-10-12 19:00', 'Europe/Rome'))->create();

        $days = TrainerSlots::days($profile, 1, $now);

        // 18:00 ends when the booking starts; 20:00 starts when it ends.
        $this->assertSame([
            ['start' => '2026-10-12T16:00:00Z', 'maxMinutes' => 60],
            ['start' => '2026-10-12T18:00:00Z', 'maxMinutes' => 60],
        ], $days[0]['slots']);
        $this->assertTrue(TrainerSlots::isFree($profile, CarbonImmutable::parse('2026-10-12 20:00', 'Europe/Rome'), 60, $now));
        $this->assertTrue(TrainerSlots::isFree($profile, CarbonImmutable::parse('2026-10-12 18:00', 'Europe/Rome'), 60, $now));
    }

    public function test_the_other_half_hour_after_a_30_minute_session()
    {
        $now = CarbonImmutable::parse('2026-10-12 08:00', 'Europe/Rome');
        $profile = $this->profile([[1, '18:00', '21:00']], ['session_minutes' => [30, 60]]);
        Booking::factory()->for($profile)->confirmed()->at(CarbonImmutable::parse('2026-10-12 18:00', 'Europe/Rome'), 30)->create();

        $days = TrainerSlots::days($profile, 1, $now);

        // 18:00–18:30 is booked: 18:30 is free, for a 30-minute session only.
        $this->assertSame([
            ['start' => '2026-10-12T16:30:00Z', 'maxMinutes' => 30],
            ['start' => '2026-10-12T17:00:00Z', 'maxMinutes' => 60],
            ['start' => '2026-10-12T18:00:00Z', 'maxMinutes' => 60],
        ], $days[0]['slots']);
    }

    public function test_no_half_hour_without_30_minute_sessions()
    {
        $now = CarbonImmutable::parse('2026-10-12 08:00', 'Europe/Rome');
        $start = CarbonImmutable::parse('2026-10-12 18:00', 'Europe/Rome');

        // Only 1-hour sessions: nobody can book the half hour.
        $hourOnly = $this->profile([[1, '18:00', '21:00']], ['session_minutes' => [60]]);
        Booking::factory()->for($hourOnly)->confirmed()->at($start, 30)->create();

        $this->assertSame(['2026-10-12T17:00:00Z', '2026-10-12T18:00:00Z'], array_column(TrainerSlots::days($hourOnly, 1, $now)[0]['slots'], 'start'));
    }

    public function test_a_full_day_and_expired_requests()
    {
        $now = CarbonImmutable::parse('2026-10-12 08:00', 'Europe/Rome');
        $profile = $this->profile([[1, '18:00', '21:00'], [2, '18:00', '21:00']], ['max_sessions_per_day' => 1]);
        Booking::factory()->for($profile)->confirmed()->at(CarbonImmutable::parse('2026-10-12 20:00', 'Europe/Rome'))->create();
        // Not answered in time: the slot is free again, even before bookings:expire runs.
        Booking::factory()->for($profile)->expired()->at(CarbonImmutable::parse('2026-10-13 18:00', 'Europe/Rome'))->create();

        $days = TrainerSlots::days($profile, 2, $now);

        // "Massimo sedute al giorno": 1, already booked on Monday.
        $this->assertSame([], $days[0]['slots']);
        $this->assertSame('2026-10-13T16:00:00Z', $days[1]['slots'][0]['start']);
    }
}
