<?php

namespace App\Support;

use App\Models\Conversation;
use App\Models\TrainerProfile;

/**
 * The dots of the trainer's menu (tab bar on phones, sidebar on desktop):
 * the requests waiting for an answer and the chats not read.
 */
final class TrainerTabCounts
{
    /** @return array{pendingCount: int, unreadChats: int} */
    public static function for(?TrainerProfile $profile): array
    {
        if ($profile === null) {
            return ['pendingCount' => 0, 'unreadChats' => 0];
        }

        return [
            'pendingCount' => $profile->bookings()->awaitingAnswer()->fromClient()->count(),
            // Conversations with messages the trainer hasn't read.
            'unreadChats' => Conversation::query()
                ->whereNotNull('last_message_at')
                ->where(fn ($unread) => $unread->whereNull('trainer_read_at')->orWhereColumn('trainer_read_at', '<', 'last_message_at'))
                ->whereHas('trainerClient', fn ($record) => $record->where('trainer_profile_id', $profile->id)->whereNotNull('user_id'))
                ->count(),
        ];
    }
}
