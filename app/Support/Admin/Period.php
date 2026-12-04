<?php

namespace App\Support\Admin;

use App\Support\TrainerSlots;
use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/**
 * The period of the admin numbers: "Oggi", "7 giorni", "30 giorni",
 * "90 giorni" or "Personalizzato" (?periodo=personalizzato&dal=2026-10-01&al=2026-10-31).
 * Rome days, today included; compared with the same number of days just
 * before. The charts go day by day, or week by week past 92 days.
 */
final readonly class Period
{
    public const PRESETS = ['oggi' => 1, '7g' => 7, '30g' => 30, '90g' => 90];

    public const CUSTOM = 'personalizzato';

    public const DEFAULT = '30g';

    /** A custom period at most this long: two years. */
    public const MAX_DAYS = 731;

    /** Up to this many days the charts go day by day. */
    private const DAILY_UP_TO = 92;

    private function __construct(
        public string $key,
        /** Rome midnight of the first day. */
        public CarbonImmutable $from,
        /** The last second of the last day (Rome). */
        public CarbonImmutable $to,
    ) {}

    /**
     * From the query string, validated (a wrong value is a 422 / back with errors).
     */
    public static function fromRequest(Request $request, ?CarbonImmutable $now = null): self
    {
        $data = $request->validate([
            'periodo' => ['nullable', 'string', Rule::in([...array_keys(self::PRESETS), self::CUSTOM])],
            'dal' => ['nullable', 'required_if:periodo,'.self::CUSTOM, 'date_format:Y-m-d'],
            'al' => ['nullable', 'required_if:periodo,'.self::CUSTOM, 'date_format:Y-m-d', 'after_or_equal:dal'],
        ]);

        $now = ($now ?? CarbonImmutable::now())->setTimezone(TrainerSlots::TIMEZONE);
        $key = $data['periodo'] ?? self::DEFAULT;

        if ($key !== self::CUSTOM) {
            return self::lastDays($key, $now);
        }

        // Validated above as Y-m-d.
        $from = CarbonImmutable::parse((string) $data['dal'], TrainerSlots::TIMEZONE)->startOfDay();
        // Never past today: the future has no numbers.
        $to = min(CarbonImmutable::parse((string) $data['al'], TrainerSlots::TIMEZONE)->endOfDay(), $now->endOfDay());

        if ($from > $to) {
            $from = $to->startOfDay();
        }

        if ($from->diffInDays($to) >= self::MAX_DAYS) {
            $from = $to->startOfDay()->subDays(self::MAX_DAYS - 1);
        }

        return new self(self::CUSTOM, $from, $to);
    }

    public static function lastDays(string $key, ?CarbonImmutable $now = null): self
    {
        $now = ($now ?? CarbonImmutable::now())->setTimezone(TrainerSlots::TIMEZONE);
        $days = self::PRESETS[$key] ?? self::PRESETS[self::DEFAULT];

        return new self(array_key_exists($key, self::PRESETS) ? $key : self::DEFAULT, $now->startOfDay()->subDays($days - 1), $now->endOfDay());
    }

    public function days(): int
    {
        return (int) round($this->from->diffInDays($this->to)) ?: 1;
    }

    /** The same number of days just before. */
    public function previous(): self
    {
        $to = $this->from->subSecond();

        return new self($this->key, $to->startOfDay()->subDays($this->days() - 1), $to);
    }

    /** "day" or "week": how the charts group the period. */
    public function bucket(): string
    {
        return $this->days() <= self::DAILY_UP_TO ? 'day' : 'week';
    }

    /** The key of the bucket of a moment: "2026-11-06", or the Monday of its week. */
    public function bucketOf(mixed $date): string
    {
        $rome = CarbonImmutable::parse($date)->setTimezone(TrainerSlots::TIMEZONE);

        return ($this->bucket() === 'day' ? $rome : $rome->startOfWeek())->toDateString();
    }

    /**
     * Every bucket of the period, in order, also the empty ones.
     *
     * @return list<string>
     */
    public function buckets(): array
    {
        $keys = [];
        $step = $this->bucket() === 'day' ? $this->from : $this->from->startOfWeek();

        for (; $step <= $this->to; $step = $this->bucket() === 'day' ? $step->addDay() : $step->addWeek()) {
            $keys[] = $step->toDateString();
        }

        return $keys;
    }

    /**
     * The two ends in UTC, for whereBetween.
     *
     * @return array{0: CarbonImmutable, 1: CarbonImmutable}
     */
    public function between(): array
    {
        return [$this->from->utc(), $this->to->utc()];
    }

    /**
     * For the pages: what is shown in the filter.
     *
     * @return array{key: string, from: string, to: string, days: int, bucket: string}
     */
    public function toArray(): array
    {
        return [
            'key' => $this->key,
            'from' => $this->from->toDateString(),
            'to' => $this->to->toDateString(),
            'days' => $this->days(),
            'bucket' => $this->bucket(),
        ];
    }
}
