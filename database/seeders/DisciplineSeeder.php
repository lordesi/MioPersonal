<?php

namespace Database\Seeders;

use App\Models\Discipline;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * The single list of disciplines, with their category (Discipline::CATEGORIES).
 * Safe to run again, production included (the migration of the categories runs
 * it): a missing discipline is added; one already there only gets its category
 * if it has none, so the names and the order chosen by the team stay.
 */
class DisciplineSeeder extends Seeder
{
    /**
     * Name => category. The first 10 in the order of the trainer
     * registration, then the ones added with the categories.
     */
    private const DISCIPLINES = [
        'Functional' => 'Forza',
        'Pesi e bodybuilding' => 'Forza',
        'Pilates' => 'Mente-corpo e mobilità',
        'Yoga' => 'Mente-corpo e mobilità',
        'Crossfit' => 'Forza',
        'Preparazione atletica' => 'Sport specifici',
        'Boxe' => 'Combattimento',
        'Calisthenics' => 'Forza',
        'Postura' => 'Mente-corpo e mobilità',
        'Running' => 'Cardio e outdoor',

        'Powerlifting' => 'Forza',
        'Kettlebell' => 'Forza',
        'TRX / sospensione' => 'Forza',
        'HIIT e circuit training' => 'Forza',
        'Stretching e mobilità' => 'Mente-corpo e mobilità',
        'Ginnastica dolce / over 60' => 'Mente-corpo e mobilità',
        'Tai Chi' => 'Mente-corpo e mobilità',
        'Kickboxing e Muay Thai' => 'Combattimento',
        'MMA' => 'Combattimento',
        'Arti marziali (Judo, Karate, BJJ)' => 'Combattimento',
        'Nuoto' => 'Cardio e outdoor',
        'Ciclismo e spinning' => 'Cardio e outdoor',
        'Triathlon' => 'Cardio e outdoor',
        'Nordic walking' => 'Cardio e outdoor',
        'Arrampicata' => 'Cardio e outdoor',
        'Danza fitness / Zumba' => 'Musicali',
        'Padel e tennis (preparazione fisica)' => 'Sport specifici',
    ];

    public function run(): void
    {
        DB::transaction(function () {
            $existing = Discipline::query()->get()->keyBy('slug');
            $sort = (int) $existing->max('sort');

            foreach (self::DISCIPLINES as $name => $category) {
                $discipline = $existing->get(Str::slug($name));

                if ($discipline === null) {
                    Discipline::create([
                        'name' => $name,
                        'slug' => Str::slug($name),
                        'category' => $category,
                        'sort' => $sort += 10,
                    ]);
                } elseif ($discipline->category === null) {
                    $discipline->update(['category' => $category]);
                }
            }
        });
    }
}
