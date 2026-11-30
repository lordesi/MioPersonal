<?php

namespace App\Models;

use App\Support\CatalogOptions;
use Database\Factories\DisciplineFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Support\Carbon;

/**
 * One list for the whole app: search, trainer registration, admin.
 *
 * @property int $id
 * @property string $name
 * @property string $slug
 * @property string|null $category one of CATEGORIES; null = OTHER_CATEGORY
 * @property int $sort
 * @property bool $is_active
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 * @property-read int|null $trainer_profiles_count
 */
#[Fillable(['name', 'slug', 'category', 'sort', 'is_active'])]
class Discipline extends Model
{
    /** @use HasFactory<DisciplineFactory> */
    use HasFactory;

    /** The groups of the menus, in this order. */
    public const CATEGORIES = [
        'Forza',
        'Mente-corpo e mobilità',
        'Combattimento',
        'Cardio e outdoor',
        'Musicali',
        'Sport specifici',
    ];

    /** The group of a discipline without a category, after the others. */
    public const OTHER_CATEGORY = 'Altro';

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'sort' => 'integer',
            'is_active' => 'boolean',
        ];
    }

    protected static function booted(): void
    {
        static::saved(fn () => CatalogOptions::flush());
        static::deleted(fn () => CatalogOptions::flush());
    }

    /**
     * The trainers who teach it.
     *
     * @return BelongsToMany<TrainerProfile, $this>
     */
    public function trainerProfiles(): BelongsToMany
    {
        return $this->belongsToMany(TrainerProfile::class, 'trainer_profile_discipline');
    }

    /**
     * @param  Builder<self>  $query
     */
    public function scopeActive(Builder $query): void
    {
        $query->where('is_active', true);
    }

    /**
     * Category by category (in the order of CATEGORIES, "Altro" last), then
     * the team's order: the flat lists follow the grouped menus.
     *
     * @param  Builder<self>  $query
     */
    public function scopeOrdered(Builder $query): void
    {
        $cases = implode(' ', array_fill(0, count(self::CATEGORIES), 'when ? then ?'));
        $bindings = [];

        foreach (self::CATEGORIES as $position => $category) {
            array_push($bindings, $category, $position);
        }

        $query->orderByRaw("case category {$cases} else ? end", [...$bindings, count(self::CATEGORIES)])
            ->orderBy('sort')
            ->orderBy('id');
    }
}
