<?php

namespace App\Support;

use App\Models\Booking;
use Carbon\CarbonInterface;

/**
 * The dates of the notifications (push and bell): saved in UTC, written in
 * Rome time and in Italian.
 */
final class BookingMailData
{
    /** "gio 29 ott alle 18:30" */
    public static function when(CarbonInterface $date): string
    {
        return self::rome($date)->isoFormat('ddd D MMM [alle] HH:mm');
    }

    /** "mer 28 ott": the day of the session. */
    public static function day(Booking $booking): string
    {
        return self::rome($booking->starts_at)->isoFormat('ddd D MMM');
    }

    /** "13:00": when the session starts. */
    public static function hour(Booking $booking): string
    {
        return self::rome($booking->starts_at)->format('H:i');
    }

    /** "+393912391238" → "+39 391 239 1238"; other numbers as they are. */
    public static function phone(?string $phone): ?string
    {
        if ($phone !== null && preg_match('/^\+39(\d{3})(\d{3})(\d{3,})$/', $phone, $parts) === 1) {
            return "+39 {$parts[1]} {$parts[2]} {$parts[3]}";
        }

        return $phone;
    }

    private static function rome(CarbonInterface $date): CarbonInterface
    {
        return $date->timezone('Europe/Rome')->locale('it');
    }
}
