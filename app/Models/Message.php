<?php

namespace App\Models;

use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * A message of "Messaggi": text, a PDF ("la scheda"), a photo, a voice
 * message, or text with a PDF or a photo. The files last ATTACHMENT_DAYS, then messages:expire-attachments
 * deletes them and empties the path: the text and the name stay.
 *
 * @property int $id
 * @property int $conversation_id
 * @property int $sender_id
 * @property int|null $reply_to_id the message this one answers
 * @property string|null $body
 * @property string|null $attachment_kind 'pdf', 'photo' or 'audio'
 * @property string|null $attachment_path null once expired
 * @property string|null $attachment_name
 * @property int|null $attachment_size bytes
 * @property int|null $attachment_width px, photos only
 * @property int|null $attachment_height px, photos only
 * @property int|null $attachment_duration seconds, voice messages only
 * @property CarbonImmutable|null $created_at
 * @property CarbonImmutable|null $edited_at "Modificato"
 * @property CarbonImmutable|null $unsent_at deleted for everyone: a placeholder stays
 * @property CarbonImmutable|null $changed_at the last edit or deletion, for the poll
 * @property-read Conversation $conversation
 * @property-read User $sender
 * @property-read Message|null $replyTo
 * @property-read Collection<int, MessageHide> $hides
 */
#[Fillable(['sender_id', 'reply_to_id', 'body', 'attachment_kind', 'attachment_path', 'attachment_name', 'attachment_size', 'attachment_width', 'attachment_height', 'attachment_duration'])]
class Message extends Model
{
    public const UPDATED_AT = null;

    /** Private: the files are served through MessagesController@download and @photo. */
    public const DISK = 'local';

    public const BODY_MAX = 2000;

    public const ATTACHMENT_MAX_KB = 10240;

    public const PHOTO_MAX_KB = 10240;

    public const AUDIO_MAX_KB = 10240;

    /** A voice message lasts at most this long (the composer stops there). */
    public const AUDIO_MAX_SECONDS = 300;

    /** The PDFs, the photos and the voice messages are deleted after these many days. */
    public const ATTACHMENT_DAYS = 10;

    public const KIND_PDF = 'pdf';

    public const KIND_PHOTO = 'photo';

    public const KIND_AUDIO = 'audio';

    /** Sent and returned by the poll at most at once. */
    public const PAGE = 50;

    /** "Modifica": the text of one's own message, for this long after sending. */
    public const EDIT_MINUTES = 15;

    /** "Elimina per tutti": one's own message, for this long after sending. */
    public const UNSEND_HOURS = 48;

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'edited_at' => 'datetime',
            'unsent_at' => 'datetime',
            'changed_at' => 'datetime',
        ];
    }

    public function isUnsent(): bool
    {
        return $this->unsent_at !== null;
    }

    public function canEditBy(User $user): bool
    {
        return $this->sender_id === $user->id
            && ! $this->isUnsent()
            && $this->body !== null
            && $this->created_at !== null
            && $this->created_at->greaterThan(now()->subMinutes(self::EDIT_MINUTES));
    }

    public function canUnsendBy(User $user): bool
    {
        return $this->sender_id === $user->id
            && ! $this->isUnsent()
            && $this->created_at !== null
            && $this->created_at->greaterThan(now()->subHours(self::UNSEND_HOURS));
    }

    /** Hidden by this user ("Elimina per me"), from the hides loaded or a query. */
    public function hiddenFor(User $user): bool
    {
        return $this->hides->contains('user_id', $user->id);
    }

    /** "Foto", "Messaggio vocale", the PDF name or the text: the quote of a reply, the list. */
    public function preview(): string
    {
        return match (true) {
            $this->isUnsent() => 'Messaggio eliminato',
            $this->body !== null => $this->body,
            $this->isPhoto() => 'Foto',
            $this->isAudio() => 'Messaggio vocale',
            default => $this->attachment_name ?? '',
        };
    }

    public function isPhoto(): bool
    {
        return $this->attachment_kind === self::KIND_PHOTO;
    }

    public function isAudio(): bool
    {
        return $this->attachment_kind === self::KIND_AUDIO;
    }

    /** The type the voice message is played with, from the extension it was saved with. */
    public function audioMimeType(): string
    {
        return match (pathinfo((string) $this->attachment_path, PATHINFO_EXTENSION)) {
            'webm' => 'audio/webm',
            'ogg' => 'audio/ogg',
            default => 'audio/mp4',
        };
    }

    public function attachmentExpiresAt(): ?CarbonImmutable
    {
        return $this->attachment_kind === null || $this->created_at === null
            ? null
            : $this->created_at->addDays(self::ATTACHMENT_DAYS);
    }

    /** There was a file, and it has been deleted. */
    public function attachmentExpired(): bool
    {
        return $this->attachment_kind !== null && $this->attachment_path === null;
    }

    /**
     * @return BelongsTo<Conversation, $this>
     */
    public function conversation(): BelongsTo
    {
        return $this->belongsTo(Conversation::class);
    }

    /**
     * @return BelongsTo<Message, $this>
     */
    public function replyTo(): BelongsTo
    {
        return $this->belongsTo(Message::class, 'reply_to_id');
    }

    /**
     * @return HasMany<MessageHide, $this>
     */
    public function hides(): HasMany
    {
        return $this->hasMany(MessageHide::class);
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function sender(): BelongsTo
    {
        return $this->belongsTo(User::class, 'sender_id');
    }
}
