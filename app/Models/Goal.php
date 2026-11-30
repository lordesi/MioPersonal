<?php

namespace App\Models;

use App\Support\CatalogOptions;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Carbon;

/**
 * A training goal: the client's one (`client_preferences.goal`), the trainer's
 * list (`trainer_profiles.goals`) and the "Obiettivo" filter of the search.
 * Saved by slug. Training goals only, never health data: no injuries,
 * pregnancy, back pain or similar (see GoalSeeder).
 *
 * @property int $id
 * @property string $slug
 * @property string $name
 * @property int $sort_order
 * @property bool $is_active
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 */
#[Fillable(['slug', 'name', 'sort_order', 'is_active'])]
class Goal extends Model
{
    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'sort_order' => 'integer',
            'is_active' => 'boolean',
        ];
    }

    protected static function booted(): void
    {
        static::saved(fn () => CatalogOptions::flush());
        static::deleted(fn () => CatalogOptions::flush());
    }

    /**
     * @param  Builder<self>  $query
     */
    public function scopeActive(Builder $query): void
    {
        $query->where('is_active', true);
    }
}
