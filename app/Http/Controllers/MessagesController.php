<?php

namespace App\Http\Controllers;

use App\Enums\UserRole;
use App\Http\Controllers\Concerns\BuildsTrainerArea;
use App\Models\Conversation;
use App\Models\Message;
use App\Models\MessageHide;
use App\Models\TrainerClient;
use App\Models\User;
use App\Notifications\MessageReceived;
use App\Rules\ImagePixels;
use App\Support\ClientBookingData;
use App\Support\SafeImage;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * "Messaggi": a trainer and their registered clients (trainer_clients with
 * an account) write to each other, with photos, PDFs and voice messages that last
 * Message::ATTACHMENT_DAYS. No sockets: the open conversation asks for the
 * new messages every few seconds (poll), the list every 20.
 */
class MessagesController extends Controller
{
    use BuildsTrainerArea;

    /** The poll gives at most these many messages at once. */
    public const POLL_MAX = 100;

    /** "Ti ha scritto un messaggio": at most one push per conversation in this time. */
    public const PUSH_EVERY_MINUTES = 5;

    /** The voice messages as the browsers record them, as the server reads them. */
    public const AUDIO_TYPES = ['audio/mp4', 'video/mp4', 'audio/x-m4a', 'audio/m4a', 'audio/aac', 'audio/webm', 'video/webm', 'audio/ogg', 'application/ogg', 'video/ogg'];

    /** "Sta scrivendo…" lasts this long after the last key (the composer calls every few seconds). */
    public const TYPING_SECONDS = 6;

    /**
     * The Inbox of the client and of the trainer: the chats ("?con=12" opens
     * one) and, on the page, the notifications ("?sezione=notifiche").
     */
    public function index(Request $request): Response|RedirectResponse
    {
        /** @var User $user */
        $user = $request->user();

        $isTrainer = $user->role === UserRole::Trainer;
        $records = $this->records($user);
        $selected = $records->firstWhere('id', $request->integer('con'));

        return Inertia::render($isTrainer ? 'trainer/messages' : 'client/messages', [
            'conversations' => function () use ($records, $user, $selected, $isTrainer) {
                $unread = $this->unreadCounts($records, $user);

                return $records->map(fn (TrainerClient $record) => [
                    ...$this->summary($record, $user),
                    // The number on the row: the other one's messages not read yet.
                    // The open one is read now (thread()).
                    'unreadCount' => $record->is($selected) ? 0 : $unread->get($record->conversation->id ?? 0, 0),
                    // Under the name: what the trainer teaches ("Boxe"); for the trainer, nothing.
                    'subtitle' => $isTrainer ? null : $record->trainerProfile->disciplines->first()?->name,
                ])->values()->all();
            },
            'selected' => fn () => $selected === null ? null : $this->thread($selected, $user),
            // The trainer layout: the dots and the notice on the profile.
            ...($isTrainer ? ['trainerArea' => $this->trainerArea()] : []),
        ]);
    }

    /**
     * "Sta scrivendo…": the composer calls it while the user types (at most
     * every few seconds); the other side reads it with the poll. Only in the
     * cache, for TYPING_SECONDS: nothing is saved.
     */
    public function typing(Request $request, TrainerClient $record): HttpResponse
    {
        $user = $this->authorizeRecord($request, $record);

        Cache::put($this->typingKey($record, $user), true, now()->addSeconds(self::TYPING_SECONDS));

        return response()->noContent();
    }

    private function typingKey(TrainerClient $record, User $user): string
    {
        return "chat-typing:{$record->id}:{$user->id}";
    }

    private function otherTyping(TrainerClient $record, User $user): bool
    {
        return Cache::has($this->typingKey($record, $this->other($record, $user)));
    }

    /**
     * The messages after `?after=`, oldest first, and whether the other
     * person is typing. Marks the conversation as read.
     */
    public function poll(Request $request, TrainerClient $record): JsonResponse
    {
        $user = $this->authorizeRecord($request, $record);
        $conversation = $record->conversation;

        if ($conversation === null) {
            return response()->json(['messages' => [], 'changed' => [], 'otherTyping' => $this->otherTyping($record, $user), 'now' => now()->getTimestamp()]);
        }

        $conversation->setRelation('trainerClient', $record);
        $after = $request->integer('after');
        $messages = $conversation->messagesFor($user)
            ->where('id', '>', $after)
            ->with('replyTo')
            ->orderBy('id')
            ->limit(self::POLL_MAX)
            ->get();
        // Edited or deleted since the last poll (`?since=`, its `now`): the
        // messages already on the screen change in place.
        $since = $request->integer('since');
        $changed = $since === 0 ? collect() : $conversation->messagesFor($user)
            ->where('id', '<=', $after)
            ->where('changed_at', '>=', now()->setTimestamp($since))
            ->with('replyTo')
            ->orderBy('id')
            ->limit(self::POLL_MAX)
            ->get();

        if ($conversation->unreadFor($user)) {
            $conversation->markReadBy($user);
        }

        return response()->json([
            'messages' => $messages->map(fn (Message $message) => $this->message($message, $record, $user))->all(),
            'changed' => $changed->map(fn (Message $message) => $this->message($message, $record, $user))->all(),
            'otherReadAt' => $this->otherReadAt($conversation, $user),
            'otherTyping' => $this->otherTyping($record, $user),
            'now' => now()->getTimestamp(),
        ]);
    }

    /** "Messaggi precedenti": the page before `?before=`, oldest first. */
    public function older(Request $request, TrainerClient $record): JsonResponse
    {
        $user = $this->authorizeRecord($request, $record);
        $conversation = $record->conversation;

        if ($conversation === null) {
            return response()->json(['messages' => [], 'hasOlder' => false]);
        }

        $conversation->setRelation('trainerClient', $record);
        $messages = $conversation->messagesFor($user)
            ->where('id', '<', $request->integer('before'))
            ->with('replyTo')
            ->orderByDesc('id')
            ->limit(Message::PAGE + 1)
            ->get();

        return response()->json([
            'messages' => $messages->take(Message::PAGE)->reverse()->map(fn (Message $message) => $this->message($message, $record, $user))->values()->all(),
            'hasOlder' => $messages->count() > Message::PAGE,
        ]);
    }

    /** Text, a PDF, a photo, a voice message, or text with a PDF or a photo. The conversation is made with the first message. */
    public function store(Request $request, TrainerClient $record): JsonResponse
    {
        $user = $this->authorizeRecord($request, $record);

        $data = $request->validate([
            'body' => ['nullable', 'string', 'max:'.Message::BODY_MAX, 'required_without_all:attachment,photo,audio'],
            'attachment' => ['nullable', 'file', 'mimes:pdf', 'max:'.Message::ATTACHMENT_MAX_KB],
            'photo' => ['nullable', 'prohibits:attachment', 'image', new ImagePixels, 'mimes:jpg,jpeg,png', 'max:'.Message::PHOTO_MAX_KB],
            // Recorded in the browser: AAC in MP4 (Safari, recent Chrome), Opus in WebM or Ogg (the others).
            'audio' => ['nullable', 'prohibits:attachment,photo,body', 'file', 'mimetypes:'.implode(',', self::AUDIO_TYPES), 'max:'.Message::AUDIO_MAX_KB],
            'duration' => ['nullable', 'required_with:audio', 'integer', 'min:0', 'max:'.Message::AUDIO_MAX_SECONDS],
            // "Rispondi": a message of this conversation.
            'reply_to' => ['nullable', 'integer', Rule::exists('messages', 'id')->where('conversation_id', $record->conversation->id ?? 0)],
        ], [
            'body.required_without_all' => 'Scrivi un messaggio o allega una foto o un PDF.',
            'body.max' => 'Il messaggio può avere al massimo '.Message::BODY_MAX.' caratteri.',
            'attachment.mimes' => 'Puoi allegare solo file PDF.',
            'attachment.max' => 'Il PDF può pesare al massimo '.intdiv(Message::ATTACHMENT_MAX_KB, 1024).' MB.',
            'photo.prohibits' => 'Manda la foto e il PDF in due messaggi.',
            'photo.image' => 'La foto deve essere un\'immagine JPG o PNG.',
            'photo.mimes' => 'La foto deve essere un\'immagine JPG o PNG.',
            'photo.max' => 'La foto può pesare al massimo '.intdiv(Message::PHOTO_MAX_KB, 1024).' MB.',
            'photo.uploaded' => 'Non siamo riusciti a caricare la foto: riprova.',
            'audio.prohibits' => 'Il vocale si manda da solo, senza testo né allegati.',
            'audio.mimetypes' => 'Non siamo riusciti a leggere il vocale: riprova.',
            'audio.max' => 'Il vocale è troppo lungo.',
            'audio.uploaded' => 'Non siamo riusciti a caricare il vocale: riprova.',
            'duration.max' => 'Il vocale può durare al massimo '.intdiv(Message::AUDIO_MAX_SECONDS, 60).' minuti.',
            'reply_to.exists' => 'Il messaggio a cui rispondi non c\'è più.',
        ]);

        /** @var UploadedFile|null $pdf */
        $pdf = $data['attachment'] ?? null;
        /** @var UploadedFile|null $photo */
        $photo = $data['photo'] ?? null;
        /** @var UploadedFile|null $audio */
        $audio = $data['audio'] ?? null;
        $duration = isset($data['duration']) ? (int) $data['duration'] : null;
        /** @var string|null $body */
        $body = $data['body'] ?? null;
        $replyTo = isset($data['reply_to']) ? (int) $data['reply_to'] : null;
        $written = null;

        try {
            $message = DB::transaction(function () use ($record, $user, $body, $replyTo, $pdf, $photo, $audio, $duration, &$written) {
                $conversation = Conversation::query()->firstOrCreate(['trainer_client_id' => $record->id]);
                $conversation->setRelation('trainerClient', $record);
                $attachment = [];

                if ($pdf !== null) {
                    $written = $pdf->storeAs($conversation->folder(), Str::uuid().'.pdf', Message::DISK) ?: null;
                    $attachment = [
                        'attachment_kind' => Message::KIND_PDF,
                        'attachment_path' => $written,
                        'attachment_name' => $this->fileName($pdf),
                        'attachment_size' => $pdf->getSize(),
                    ];
                } elseif ($photo !== null) {
                    $written = SafeImage::store($photo, $conversation->folder(), Message::DISK);
                    $contents = (string) Storage::disk(Message::DISK)->get($written);
                    $size = @getimagesizefromstring($contents) ?: [null, null];
                    $attachment = [
                        'attachment_kind' => Message::KIND_PHOTO,
                        'attachment_path' => $written,
                        'attachment_name' => $this->photoName($written),
                        'attachment_size' => strlen($contents),
                        'attachment_width' => $size[0],
                        'attachment_height' => $size[1],
                    ];
                } elseif ($audio !== null) {
                    $extension = $this->audioExtension($audio);
                    $written = $audio->storeAs($conversation->folder(), Str::uuid().'.'.$extension, Message::DISK) ?: null;
                    $attachment = [
                        'attachment_kind' => Message::KIND_AUDIO,
                        'attachment_path' => $written,
                        'attachment_name' => 'Vocale '.now()->timezone('Europe/Rome')->format('d-m-Y H.i').'.'.$extension,
                        'attachment_size' => $audio->getSize(),
                        'attachment_duration' => $duration,
                    ];
                }

                /** @var Message $message */
                $message = $conversation->messages()->create([
                    'sender_id' => $user->id,
                    'reply_to_id' => $replyTo,
                    'body' => $body,
                    ...$attachment,
                ]);

                $conversation->forceFill([
                    'last_message_at' => $message->created_at,
                    $conversation->isTrainer($user) ? 'trainer_read_at' : 'client_read_at' => $message->created_at,
                ])->save();

                return $message;
            });
        } catch (\Throwable $exception) {
            if ($written !== null) {
                Storage::disk(Message::DISK)->delete($written);
            }

            if ($exception instanceof \RuntimeException && $photo !== null && $written === null) {
                throw ValidationException::withMessages(['photo' => 'Non siamo riusciti a leggere la foto: prova con un\'altra.']);
            }

            throw $exception;
        }

        // Sent: no more "sta scrivendo…" on the other side.
        Cache::forget($this->typingKey($record, $user));
        $this->notifyOther($record, $user, $message);

        return response()->json(['message' => $this->message($message, $record, $user)], 201);
    }

    /** "Modifica": the text of one's own message, within Message::EDIT_MINUTES. */
    public function update(Request $request, TrainerClient $record, Message $message): JsonResponse
    {
        $user = $this->authorizeMessage($request, $record, $message);
        abort_unless($message->canEditBy($user), 403, 'Questo messaggio non si può più modificare.');

        $data = $request->validate([
            'body' => ['required', 'string', 'max:'.Message::BODY_MAX],
        ], [
            'body.required' => 'Il messaggio non può essere vuoto.',
            'body.max' => 'Il messaggio può avere al massimo '.Message::BODY_MAX.' caratteri.',
        ]);

        if ($data['body'] !== $message->body) {
            $message->forceFill(['body' => $data['body'], 'edited_at' => now(), 'changed_at' => now()])->save();
        }

        return response()->json(['message' => $this->message($message->load('replyTo'), $record, $user)]);
    }

    /**
     * "Elimina": `per=tutti` for one's own message within
     * Message::UNSEND_HOURS (the file is deleted, a placeholder stays),
     * `per=me` for any message (only this user stops seeing it).
     */
    public function destroy(Request $request, TrainerClient $record, Message $message): JsonResponse|HttpResponse
    {
        $user = $this->authorizeMessage($request, $record, $message);
        $data = $request->validate(['per' => ['required', 'in:tutti,me']]);

        if ($data['per'] === 'me') {
            MessageHide::query()->firstOrCreate(['message_id' => $message->id, 'user_id' => $user->id]);

            return response()->noContent();
        }

        abort_unless($message->canUnsendBy($user), 403, 'Questo messaggio non si può più eliminare per tutti.');
        $path = $message->attachment_path;

        $message->forceFill([
            'body' => null,
            'attachment_kind' => null,
            'attachment_path' => null,
            'attachment_name' => null,
            'attachment_size' => null,
            'attachment_width' => null,
            'attachment_height' => null,
            'attachment_duration' => null,
            'unsent_at' => now(),
            'changed_at' => now(),
        ])->save();

        if ($path !== null) {
            Storage::disk(Message::DISK)->delete($path);
        }

        return response()->json(['message' => $this->message($message->load('replyTo'), $record, $user)]);
    }

    /** "Elimina chat": the messages so far are gone for this user only; the new ones show. */
    public function clear(Request $request, TrainerClient $record): HttpResponse
    {
        $user = $this->authorizeRecord($request, $record);
        $conversation = $record->conversation;

        if ($conversation !== null) {
            $conversation->setRelation('trainerClient', $record);
            $conversation->forceFill([
                $conversation->isTrainer($user) ? 'trainer_cleared_id' : 'client_cleared_id' => (int) $conversation->messages()->max('id'),
            ])->save();
        }

        return response()->noContent();
    }

    /**
     * "Fissa chat" / "Togli dai fissati", for this user only. A chat without
     * messages yet gets its conversation now, to remember it.
     */
    public function pin(Request $request, TrainerClient $record): HttpResponse
    {
        $user = $this->authorizeRecord($request, $record);
        $pinned = $request->validate(['pinned' => ['required', 'boolean']])['pinned'];
        $conversation = Conversation::query()->firstOrCreate(['trainer_client_id' => $record->id]);
        $conversation->setRelation('trainerClient', $record);
        $conversation->forceFill([
            $conversation->isTrainer($user) ? 'trainer_pinned_at' : 'client_pinned_at' => $pinned ? now() : null,
        ])->save();

        return response()->noContent();
    }

    /** A message of this conversation, seen by this user. */
    private function authorizeMessage(Request $request, TrainerClient $record, Message $message): User
    {
        $user = $this->authorizeRecord($request, $record);
        $conversation = $record->conversation;
        abort_unless($conversation !== null && $message->conversation_id === $conversation->id, 404);
        $conversation->setRelation('trainerClient', $record);
        abort_if($message->id <= $conversation->clearedIdFor($user) || $message->hiddenFor($user), 404);

        return $user;
    }

    /**
     * The push to the other person: not while they have the conversation
     * open (the poll marks it read every few seconds), and at most one every
     * PUSH_EVERY_MINUTES per conversation, so a burst of messages rings once.
     */
    private function notifyOther(TrainerClient $record, User $sender, Message $message): void
    {
        $other = $this->other($record, $sender);
        $conversation = $message->conversation;
        $conversation->setRelation('trainerClient', $record);
        $readAt = $conversation->isTrainer($other) ? $conversation->trainer_read_at : $conversation->client_read_at;

        if ($readAt !== null && $readAt->greaterThan(now()->subMinute())) {
            return;
        }

        if (! Cache::add("chat-push:{$conversation->id}:{$other->id}", true, now()->addMinutes(self::PUSH_EVERY_MINUTES))) {
            return;
        }

        $other->notify(new MessageReceived($record, $message));
    }

    /** The PDF or the photo of a message, with the name it was sent with. */
    public function download(Request $request, TrainerClient $record, Message $message): StreamedResponse
    {
        $this->authorizeFile($request, $record, $message);

        return Storage::disk(Message::DISK)->download(
            (string) $message->attachment_path,
            $message->attachment_name ?? ($message->isPhoto() ? 'foto.jpg' : 'scheda.pdf'),
        );
    }

    /**
     * A voice message, played in the bubble. A file response: the players
     * ask for it in pieces (Range), and Safari plays nothing without.
     */
    public function audio(Request $request, TrainerClient $record, Message $message): BinaryFileResponse
    {
        $this->authorizeFile($request, $record, $message);
        abort_unless($message->isAudio(), 404);

        return response()->file(Storage::disk(Message::DISK)->path((string) $message->attachment_path), [
            'Content-Type' => $message->audioMimeType(),
            'Cache-Control' => 'private, max-age='.(Message::ATTACHMENT_DAYS * 86400),
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    /** The photo shown in the bubble. The file never changes: cached by the browser. */
    public function photo(Request $request, TrainerClient $record, Message $message): StreamedResponse
    {
        $this->authorizeFile($request, $record, $message);
        abort_unless($message->isPhoto(), 404);

        return Storage::disk(Message::DISK)->response((string) $message->attachment_path, null, [
            'Cache-Control' => 'private, max-age='.(Message::ATTACHMENT_DAYS * 86400),
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    /** A file of this conversation, not expired yet. */
    private function authorizeFile(Request $request, TrainerClient $record, Message $message): void
    {
        $this->authorizeRecord($request, $record);
        abort_unless($message->conversation_id === $record->conversation?->id && $message->attachment_path !== null, 404);
    }

    /** Only the two people of the conversation: the trainer and the client with an account. */
    private function authorizeRecord(Request $request, TrainerClient $record): User
    {
        /** @var User $user */
        $user = $request->user();

        Gate::authorize('converse', $record);

        return $user;
    }

    /**
     * Who the user can write to: the pinned chats, then the latest
     * conversation first, then by name.
     *
     * @return Collection<int, TrainerClient>
     */
    private function records(User $user): Collection
    {
        $query = TrainerClient::query()
            ->whereNotNull('user_id')
            ->with(['user', 'trainerProfile.user', 'conversation.latestMessage.hides']);

        if ($user->role === UserRole::Trainer) {
            $query->where('trainer_profile_id', $user->trainerProfile->id ?? 0);
        } else {
            // The discipline under the trainer's name.
            $query->where('user_id', $user->id)->with('trainerProfile.disciplines');
        }

        return $query->get()
            ->each(fn (TrainerClient $record) => $this->visibleLatest($record, $user))
            ->sort(function (TrainerClient $a, TrainerClient $b) use ($user) {
                // "Fissa chat": on top, the last pinned first.
                $pinned = ($b->conversation?->pinnedAtFor($user)?->getTimestamp() ?? 0) <=> ($a->conversation?->pinnedAtFor($user)?->getTimestamp() ?? 0);

                if ($pinned !== 0) {
                    return $pinned;
                }

                $last = ($b->conversation?->latestMessage?->created_at?->getTimestamp() ?? 0) <=> ($a->conversation?->latestMessage?->created_at?->getTimestamp() ?? 0);

                return $last !== 0 ? $last : strcasecmp($this->other($a, $user)->name, $this->other($b, $user)->name);
            })
            ->values()
            ->toBase();
    }

    /**
     * The messages from the trainer after the client last opened each
     * conversation, by conversation id: one query for the whole list.
     *
     * @param  Collection<int, TrainerClient>  $records
     * @return Collection<int, int>
     */
    private function unreadCounts(Collection $records, User $user): Collection
    {
        $readColumn = $user->role === UserRole::Trainer ? 'conversations.trainer_read_at' : 'conversations.client_read_at';
        $clearedColumn = $user->role === UserRole::Trainer ? 'conversations.trainer_cleared_id' : 'conversations.client_cleared_id';
        $ids = $records->map(fn (TrainerClient $record) => $record->conversation?->id)->filter()->values()->all();

        if ($ids === []) {
            return collect();
        }

        return Message::query()
            ->join('conversations', 'conversations.id', '=', 'messages.conversation_id')
            ->whereIn('messages.conversation_id', $ids)
            ->where('messages.sender_id', '!=', $user->id)
            ->whereRaw("messages.id > coalesce({$clearedColumn}, 0)")
            ->whereDoesntHave('hides', fn ($hide) => $hide->where('user_id', $user->id))
            ->where(fn ($unread) => $unread
                ->whereNull($readColumn)
                ->orWhereColumn('messages.created_at', '>', $readColumn))
            ->groupBy('messages.conversation_id')
            ->selectRaw('messages.conversation_id, count(*) as unread')
            ->pluck('unread', 'messages.conversation_id')
            ->map(fn ($count) => (int) $count);
    }

    /** The other person: the client for the trainer, the trainer for the client. */
    private function other(TrainerClient $record, User $user): User
    {
        /** @var User */
        return $record->user_id === $user->id ? $record->trainerProfile->user : $record->user;
    }

    /**
     * A row of the list.
     *
     * @return array<string, mixed>
     */
    public function summary(TrainerClient $record, User $user): array
    {
        $other = $this->other($record, $user);
        $conversation = $record->conversation;
        $conversation?->setRelation('trainerClient', $record);
        $last = $this->visibleLatest($record, $user);

        return [
            'recordId' => $record->id,
            'name' => $other->name,
            'avatar' => $other->avatar,
            'lastMessage' => $last === null ? null : [
                'mine' => $last->sender_id === $user->id,
                'text' => $last->preview(),
                // The icon before the text: only when there is no text.
                'attachment' => $last->body === null ? $last->attachment_kind : null,
                'unsent' => $last->isUnsent(),
                'at' => $last->created_at === null ? null : ClientBookingData::iso($last->created_at),
            ],
            'unread' => $last !== null && ($conversation?->unreadFor($user) ?? false),
            'pinned' => $conversation?->pinnedAtFor($user) !== null,
        ];
    }

    /**
     * The last message this user sees (after "Elimina chat", not deleted
     * for them), set as `latestMessage`: the list shows and sorts by it.
     */
    private function visibleLatest(TrainerClient $record, User $user): ?Message
    {
        $conversation = $record->conversation;

        if ($conversation === null) {
            return null;
        }

        $conversation->setRelation('trainerClient', $record);
        $last = $conversation->latestMessage;

        if ($last !== null && ($last->id <= $conversation->clearedIdFor($user) || $last->hiddenFor($user))) {
            $last = $conversation->messagesFor($user)->orderByDesc('id')->first();
            $conversation->setRelation('latestMessage', $last);
        }

        return $last;
    }

    /**
     * The open conversation: the last messages, then marked as read.
     *
     * @return array<string, mixed>
     */
    public function thread(TrainerClient $record, User $user): array
    {
        $other = $this->other($record, $user);
        $conversation = $record->conversation;
        $messages = collect();

        if ($conversation !== null) {
            $conversation->setRelation('trainerClient', $record);
            $messages = $conversation->messagesFor($user)->with('replyTo')->orderByDesc('id')->limit(Message::PAGE + 1)->get();

            if ($conversation->unreadFor($user)) {
                $conversation->markReadBy($user);
            }
        }

        return [
            'recordId' => $record->id,
            'name' => $other->name,
            'avatar' => $other->avatar,
            // The client opens the trainer's public profile, the trainer the card in "Clienti".
            'href' => $record->user_id === $user->id
                ? route('trainers.show', $record->trainerProfile->slug, false)
                : route('trainer.clients', ['cliente' => $record->user_id], false),
            'subtitle' => $record->user_id === $user->id ? 'Il tuo personal trainer' : 'Cliente',
            'messages' => $messages->take(Message::PAGE)->reverse()->map(fn (Message $message) => $this->message($message, $record, $user))->values()->all(),
            'hasOlder' => $messages->count() > Message::PAGE,
            'otherReadAt' => $conversation === null ? null : $this->otherReadAt($conversation, $user),
            // "Online" or "Ultimo accesso": only to the two people of the conversation.
            'otherLastActiveAt' => $other->last_active_at === null ? null : ClientBookingData::iso($other->last_active_at),
            // The first `since` of the poll: the edits and deletions from now on.
            'now' => now()->getTimestamp(),
        ];
    }

    /** When the other person last opened the conversation: "Visto" under my messages. */
    private function otherReadAt(Conversation $conversation, User $user): ?string
    {
        $read = $conversation->isTrainer($user) ? $conversation->client_read_at : $conversation->trainer_read_at;

        return $read === null ? null : ClientBookingData::iso($read);
    }

    /**
     * @return array<string, mixed>
     */
    private function message(Message $message, TrainerClient $record, User $user): array
    {
        $expired = $message->attachmentExpired();
        $keys = ['record' => $record->id, 'message' => $message->id];
        $expiresAt = $message->attachmentExpiresAt();

        $reply = $message->reply_to_id === null ? null : $message->replyTo;

        return [
            'id' => $message->id,
            'mine' => $message->sender_id === $user->id,
            'body' => $message->body,
            'unsent' => $message->isUnsent(),
            'editedAt' => $message->edited_at === null ? null : ClientBookingData::iso($message->edited_at),
            'canEdit' => $message->canEditBy($user),
            'canUnsend' => $message->canUnsendBy($user),
            // "Rispondi": the quote over the bubble.
            'replyTo' => $reply === null ? null : [
                'id' => $reply->id,
                'mine' => $reply->sender_id === $user->id,
                'kind' => $reply->isUnsent() ? null : $reply->attachment_kind,
                'text' => Str::limit($reply->preview(), 160),
            ],
            'attachment' => $message->attachment_kind === null ? null : [
                'kind' => $message->attachment_kind,
                'name' => $message->attachment_name,
                'size' => $message->attachment_size,
                'href' => $expired ? null : route('messages.download', $keys, false),
                // What the bubble shows or plays: the photo, the voice message.
                'src' => match (true) {
                    $expired => null,
                    $message->isPhoto() => route('messages.photo', $keys, false),
                    $message->isAudio() => route('messages.audio', $keys, false),
                    default => null,
                },
                'width' => $message->attachment_width,
                'height' => $message->attachment_height,
                'duration' => $message->attachment_duration,
                'expiresAt' => $expiresAt === null ? null : ClientBookingData::iso($expiresAt),
                'expired' => $expired,
            ],
            'at' => $message->created_at === null ? null : ClientBookingData::iso($message->created_at),
        ];
    }

    /** The extension of a voice message, from what the file really is (not from its name). */
    private function audioExtension(UploadedFile $file): string
    {
        $type = (string) $file->getMimeType();

        return match (true) {
            str_contains($type, 'webm') => 'webm',
            str_contains($type, 'ogg') => 'ogg',
            default => 'm4a',
        };
    }

    /** "Foto 12-11-2026 14.05.jpg": the name of the download. */
    private function photoName(string $path): string
    {
        return 'Foto '.now()->timezone('Europe/Rome')->format('d-m-Y H.i').'.'.pathinfo($path, PATHINFO_EXTENSION);
    }

    /** "Scheda marzo.pdf": the name as sent, without folders, always ending in .pdf. */
    private function fileName(UploadedFile $file): string
    {
        $name = Str::limit(trim(basename($file->getClientOriginalName())), 120, '');
        $name = $name === '' ? 'scheda' : $name;

        return Str::endsWith(Str::lower($name), '.pdf') ? $name : "{$name}.pdf";
    }
}
