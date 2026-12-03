<?php

namespace App\Models;

use App\Support\CatalogOptions;
use Database\Factories\CityFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;

/**
 * An Italian municipality (the ISTAT list, see `php artisan
 * municipalities:import`). Called "city" in the code and in the URLs:
 * /personal-trainer/{slug}. A municipality that ISTAT merges into another is
 * switched off (is_active = false), never deleted.
 *
 * @property int $id
 * @property string $name
 * @property string $slug
 * @property string|null $istat_code 6 digits, with the leading zeros
 * @property string $province_code car plate code, e.g. MI
 * @property string|null $province_name
 * @property string $region
 * @property string|null $search_name see searchName()
 * @property bool $is_province_capital
 * @property float|null $lat the center (database/data/municipality-coordinates.csv; the capitals: cities.csv)
 * @property float|null $lng
 * @property bool $is_active
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 * @property-read string $label "Nome (SIGLA)"
 */
#[Fillable(['name', 'slug', 'istat_code', 'province_code', 'province_name', 'region', 'is_province_capital', 'lat', 'lng', 'is_active'])]
class City extends Model
{
    /** @use HasFactory<CityFactory> */
    use HasFactory;

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'lat' => 'float',
            'lng' => 'float',
            'is_province_capital' => 'boolean',
            'is_active' => 'boolean',
        ];
    }

    protected static function booted(): void
    {
        static::saving(function (City $city) {
            $city->search_name = self::searchName($city->name);
        });

        static::saved(fn () => CatalogOptions::flush());
        static::deleted(fn () => CatalogOptions::flush());
    }

    /**
     * Two municipalities can have the same name (Castro BG and Castro LE):
     * the province always goes with it.
     */
    public function getLabelAttribute(): string
    {
        return self::labelFor($this->name, $this->province_code);
    }

    public static function labelFor(string $name, string $provinceCode): string
    {
        return "{$name} ({$provinceCode})";
    }

    /**
     * The text the autocomplete compares: lowercase, without accents, with a
     * space for apostrophes and dashes. "L'Aquila" → "l aquila", "Forlì" → "forli".
     */
    public static function searchName(string $text): string
    {
        $ascii = Str::lower(Str::ascii($text));

        return Str::squish((string) preg_replace('/[^a-z0-9]+/', ' ', $ascii));
    }

    /** "L'Aquila" → "l-aquila", "Forlì" → "forli". */
    public static function slugFor(string $name): string
    {
        return Str::slug(str_replace(["'", '’'], ' ', $name));
    }

    /**
     * @param  Builder<self>  $query
     */
    public function scopeActive(Builder $query): void
    {
        $query->where('is_active', true);
    }
}
