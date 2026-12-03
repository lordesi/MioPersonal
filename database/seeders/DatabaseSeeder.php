<?php

namespace Database\Seeders;

use App\Actions\Catalog\ImportMunicipalities;
use App\Actions\Catalog\ImportMunicipalityCoordinates;
use App\Models\User;
use App\Support\Staging;
use Illuminate\Database\Seeder;

/**
 * With the model events on: they fill required fields, like the username
 * (User::creating), the invite_token of TrainerClient and the slug of
 * GroupSession.
 */
class DatabaseSeeder extends Seeder
{
    /**
     * Seed the application's database.
     */
    public function run(): void
    {
        // Needed in production too: `php artisan db:seed --class=CatalogSeeder`.
        $this->call(CatalogSeeder::class);

        // Every municipality, not only the capitals of CatalogSeeder: the city fields search them.
        app(ImportMunicipalities::class)(database_path('data/istat-comuni.csv'));
        // Their centers, for "Usa la mia posizione".
        app(ImportMunicipalityCoordinates::class)();

        // Example trainers, never in production: in local and on the staging site.
        if (app()->isLocal() || Staging::active()) {
            $this->call(DemoTrainerSeeder::class);
            $this->call(DemoGymSeeder::class);
            $this->call(DemoFeaturesSeeder::class);
        }

        // The accounts to try the staging site with.
        if (Staging::active()) {
            $this->call(StagingSeeder::class);
        }

        // User::factory(10)->create();

        User::factory()->create([
            'name' => 'Test User',
            'email' => 'test@example.com',
        ]);
    }
}
