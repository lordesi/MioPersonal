<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * "Fissa chat", for each side on its own: when the trainer or the client
 * pinned the conversation (null: not pinned). Pinned chats stay on top of
 * the list, the last pinned first.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('conversations', function (Blueprint $table) {
            $table->timestamp('trainer_pinned_at')->nullable();
            $table->timestamp('client_pinned_at')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('conversations', function (Blueprint $table) {
            $table->dropColumn(['trainer_pinned_at', 'client_pinned_at']);
        });
    }
};
