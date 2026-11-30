<?php

namespace Database\Seeders;

use App\Models\Goal;
use Illuminate\Database\Seeder;

/**
 * The single list of training goals (the migration that creates `goals` runs
 * it). Safe to run again: goals are matched by slug, never duplicated.
 *
 * Training goals only: never a goal that implies a medical condition (back
 * from an injury, pregnancy, after giving birth, back pain…). That is health
 * data and MioPersonal doesn't collect it.
 */
class GoalSeeder extends Seeder
{
    /**
     * Slug => name, in the order of the menus. The slugs are saved by clients
     * and trainers: never change one (at most 20 characters).
     */
    private const GOALS = [
        'weight_loss' => 'Dimagrimento',
        'muscle' => 'Massa muscolare e tonificazione',
        'posture' => 'Postura',
        'athletic' => 'Preparazione atletica',
        'endurance' => 'Corsa e endurance',
        'wellbeing' => 'Salute e benessere generale',
        'strength_gain' => 'Aumento della forza',
        'mobility' => 'Mobilità e flessibilità',
        'recomposition' => 'Ricomposizione corporea',
        'competition' => 'Preparazione a una gara o a un evento',
        'beginner' => 'Imparare la tecnica / iniziare da zero',
        'over_60' => 'Allenamento per over 60',
    ];

    public function run(): void
    {
        $sort = 0;

        foreach (self::GOALS as $slug => $name) {
            Goal::updateOrCreate(['slug' => $slug], ['name' => $name, 'sort_order' => $sort += 10]);
        }
    }
}
