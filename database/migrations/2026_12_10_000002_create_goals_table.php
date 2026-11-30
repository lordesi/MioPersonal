<?php

use Database\Seeders\GoalSeeder;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * The training goals move from the code (App\Enums\TrainingGoal and goals.ts)
 * to a table. The slugs are the old values, so what clients and trainers chose
 * (`client_preferences.goal`, `trainer_profiles.goals`, `search_logs.goals`)
 * stays valid as it is. Training goals only, never health data.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('goals', function (Blueprint $table) {
            $table->id();
            // Saved by clients and trainers, and in the search URL: ?obiettivo={slug}. At most 20 characters.
            $table->string('slug', 20)->unique();
            $table->string('name', 100);
            $table->unsignedSmallInteger('sort_order')->default(0);
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        // Every database needs them, the tests' one too: the validation reads them.
        (new GoalSeeder)->run();
    }

    public function down(): void
    {
        Schema::dropIfExists('goals');
    }
};
