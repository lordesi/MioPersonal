<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * "Messaggi" as on WhatsApp: the reply to a message, the text edited
 * ("Modificato"), the message deleted for everyone (a placeholder stays) or
 * only for me (message_hides), and "Elimina chat" for one side only (the id
 * of the last message the chat was emptied at). `changed_at` brings the
 * edits and the deletions to the other side with the poll.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('messages', function (Blueprint $table) {
            // No foreign key: the messages go with their conversation, and a
            // reply to a message that is gone just shows no quote.
            $table->unsignedBigInteger('reply_to_id')->nullable()->after('sender_id')->index();
            $table->timestamp('edited_at')->nullable();
            $table->timestamp('unsent_at')->nullable();
            $table->timestamp('changed_at')->nullable()->index();
        });

        Schema::create('message_hides', function (Blueprint $table) {
            $table->id();
            $table->foreignId('message_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->unique(['message_id', 'user_id']);
        });

        Schema::table('conversations', function (Blueprint $table) {
            $table->unsignedBigInteger('trainer_cleared_id')->nullable();
            $table->unsignedBigInteger('client_cleared_id')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('conversations', function (Blueprint $table) {
            $table->dropColumn(['trainer_cleared_id', 'client_cleared_id']);
        });

        Schema::dropIfExists('message_hides');

        Schema::table('messages', function (Blueprint $table) {
            $table->dropIndex(['reply_to_id']);
            $table->dropIndex(['changed_at']);
            $table->dropColumn(['reply_to_id', 'edited_at', 'unsent_at', 'changed_at']);
        });
    }
};
