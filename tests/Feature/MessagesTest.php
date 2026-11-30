<?php

namespace Tests\Feature;

use App\Actions\Account\DeleteUser;
use App\Actions\Trainer\DeleteTrainerProfile;
use App\Http\Controllers\MessagesController;
use App\Models\Conversation;
use App\Models\Message;
use App\Models\TrainerClient;
use App\Models\TrainerProfile;
use App\Models\User;
use App\Notifications\MessageReceived;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;
use NotificationChannels\WebPush\WebPushChannel;
use Tests\TestCase;

/** "Messaggi" between a trainer and their clients with an account. */
class MessagesTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        Storage::fake(Message::DISK);
    }

    /** A trainer and a registered client in their "Clienti". */
    private function pair(): TrainerClient
    {
        $profile = TrainerProfile::factory()->approved()->create();

        return TrainerClient::query()->forceCreate([
            'trainer_profile_id' => $profile->id,
            'user_id' => User::factory()->create()->id,
            'name' => 'Marco Rossi',
        ]);
    }

    private function trainerOf(TrainerClient $record): User
    {
        return $record->trainerProfile->user;
    }

    private function clientOf(TrainerClient $record): User
    {
        /** @var User */
        return $record->user;
    }

    public function test_trainer_and_client_write_to_each_other()
    {
        $record = $this->pair();

        $this->actingAs($this->trainerOf($record))
            ->postJson(route('messages.store', $record), ['body' => 'Ciao Marco, domani alle 18?'])
            ->assertCreated()
            ->assertJsonPath('message.mine', true)
            ->assertJsonPath('message.body', 'Ciao Marco, domani alle 18?');

        $this->actingAs($this->clientOf($record))
            ->getJson(route('messages.poll', ['record' => $record, 'after' => 0]))
            ->assertOk()
            ->assertJsonCount(1, 'messages')
            ->assertJsonPath('messages.0.mine', false);

        $this->actingAs($this->clientOf($record))
            ->postJson(route('messages.store', $record), ['body' => 'Perfetto!'])
            ->assertCreated();

        $this->actingAs($this->trainerOf($record))
            ->get(route('trainer.clients', ['con' => $record->id, 'chat' => 1]))
            ->assertInertia(fn (Assert $page) => $page
                ->component('trainer/clients')
                ->where('selectedRecordId', $record->id)
                ->where('chat', true)
                ->where("chats.{$record->id}.recordId", $record->id)
                ->where("chats.{$record->id}.lastMessage.text", 'Perfetto!')
                ->where('thread.name', $this->clientOf($record)->name)
                ->has('thread.messages', 2));
    }

    /** The Inbox of the trainer: the chats with the clients, "?con=" opens one. */
    public function test_the_trainer_has_an_inbox_with_the_chats()
    {
        $record = $this->pair();

        $this->actingAs($this->trainerOf($record))
            ->get(route('trainer.messages', ['con' => $record->id]))
            ->assertInertia(fn (Assert $page) => $page
                ->component('trainer/messages')
                ->has('conversations', 1)
                ->where('conversations.0.recordId', $record->id)
                ->where('selected.recordId', $record->id)
                ->where('selected.name', $this->clientOf($record)->name)
                ->has('trainerArea'));
    }

    public function test_the_list_shows_new_messages_until_the_conversation_is_opened()
    {
        $record = $this->pair();
        $this->actingAs($this->clientOf($record))->postJson(route('messages.store', $record), ['body' => 'Ciao']);

        $this->actingAs($this->trainerOf($record))
            ->get(route('trainer.clients'))
            ->assertInertia(fn (Assert $page) => $page->where("chats.{$record->id}.unread", true)->where('thread', null)->where('trainerArea.unreadChats', 1));

        $this->actingAs($this->trainerOf($record))->get(route('trainer.clients', ['con' => $record->id, 'chat' => 1]));

        $this->actingAs($this->trainerOf($record))
            ->get(route('trainer.clients'))
            ->assertInertia(fn (Assert $page) => $page->where("chats.{$record->id}.unread", false)->where('trainerArea.unreadChats', 0));
    }

    public function test_the_client_page_lists_their_trainers()
    {
        $record = $this->pair();

        $this->actingAs($this->clientOf($record))
            ->get(route('client.messages'))
            ->assertInertia(fn (Assert $page) => $page
                ->component('client/messages')
                ->where('conversations.0.name', $this->trainerOf($record)->name)
                ->where('conversations.0.lastMessage', null));
    }

    public function test_the_client_sees_how_many_messages_are_new_and_the_dot_on_messaggi()
    {
        $record = $this->pair();
        $client = $this->clientOf($record);
        $trainer = $this->trainerOf($record);

        $this->actingAs($trainer)->postJson(route('messages.store', $record), ['body' => 'Ciao!'])->assertCreated();
        $this->travel(1)->seconds();
        $this->actingAs($trainer)->postJson(route('messages.store', $record), ['body' => 'Domani alle 18?'])->assertCreated();

        $this->actingAs($client)
            ->get(route('client.home'))
            ->assertInertia(fn (Assert $page) => $page->where('clientArea.unreadChats', 1));

        $this->actingAs($client)
            ->get(route('client.messages'))
            ->assertInertia(fn (Assert $page) => $page
                ->where('conversations.0.unread', true)
                ->where('conversations.0.unreadCount', 2)
                ->where('conversations.0.subtitle', $record->trainerProfile->disciplines->first()?->name));

        // Opened: read, the dot goes away.
        $this->actingAs($client)
            ->get(route('client.messages', ['con' => $record->id]))
            ->assertInertia(fn (Assert $page) => $page->where('conversations.0.unreadCount', 0));

        $this->actingAs($client)
            ->get(route('client.messages'))
            ->assertInertia(fn (Assert $page) => $page
                ->where('conversations.0.unreadCount', 0)
                ->where('clientArea.unreadChats', 0));
    }

    public function test_the_dot_on_messaggi_is_only_for_clients()
    {
        $record = $this->pair();

        $this->actingAs($this->trainerOf($record))
            ->get(route('trainer.clients'))
            ->assertInertia(fn (Assert $page) => $page->where('clientArea', null));
    }

    public function test_the_poll_gives_only_the_messages_after_the_last_one()
    {
        $record = $this->pair();
        $trainer = $this->trainerOf($record);
        $first = $this->actingAs($trainer)->postJson(route('messages.store', $record), ['body' => 'Uno'])->json('message.id');
        $this->actingAs($trainer)->postJson(route('messages.store', $record), ['body' => 'Due']);

        $this->actingAs($this->clientOf($record))
            ->getJson(route('messages.poll', ['record' => $record, 'after' => $first]))
            ->assertJsonCount(1, 'messages')
            ->assertJsonPath('messages.0.body', 'Due');
    }

    public function test_older_messages_come_a_page_at_a_time()
    {
        $record = $this->pair();
        $conversation = Conversation::query()->create(['trainer_client_id' => $record->id]);
        foreach (range(1, Message::PAGE + 5) as $number) {
            $conversation->messages()->create(['sender_id' => $record->user_id, 'body' => "Messaggio {$number}"]);
        }
        $firstShown = (int) $conversation->messages()->orderByDesc('id')->skip(Message::PAGE - 1)->value('id');

        $this->actingAs($this->trainerOf($record))
            ->get(route('trainer.clients', ['con' => $record->id, 'chat' => 1]))
            ->assertInertia(fn (Assert $page) => $page->has('thread.messages', Message::PAGE)->where('thread.hasOlder', true));

        $this->actingAs($this->trainerOf($record))
            ->getJson(route('messages.older', ['record' => $record, 'before' => $firstShown]))
            ->assertJsonCount(5, 'messages')
            ->assertJsonPath('messages.0.body', 'Messaggio 1')
            ->assertJsonPath('hasOlder', false);
    }

    public function test_others_cannot_read_or_write()
    {
        $record = $this->pair();
        $this->actingAs($this->trainerOf($record))->postJson(route('messages.store', $record), [
            'attachment' => UploadedFile::fake()->create('scheda.pdf', 100, 'application/pdf'),
        ]);
        $message = Message::query()->sole();

        foreach ([User::factory()->create(), TrainerProfile::factory()->approved()->create()->user] as $stranger) {
            $this->actingAs($stranger)->getJson(route('messages.poll', $record))->assertNotFound();
            $this->actingAs($stranger)->getJson(route('messages.older', $record))->assertNotFound();
            $this->actingAs($stranger)->postJson(route('messages.store', $record), ['body' => 'Ciao'])->assertNotFound();
            $this->actingAs($stranger)->get(route('messages.download', ['record' => $record, 'message' => $message]))->assertNotFound();
        }

        $this->assertSame(1, Message::query()->count());
    }

    public function test_nobody_can_write_to_a_client_without_an_account()
    {
        $profile = TrainerProfile::factory()->approved()->create();
        $record = $profile->clientRecords()->create(['name' => 'Giulia Bianchi']);

        $this->actingAs($profile->user)->postJson(route('messages.store', $record), ['body' => 'Ciao'])->assertNotFound();
        $this->actingAs($profile->user)
            ->get(route('trainer.clients', ['con' => $record->id, 'chat' => 1]))
            ->assertInertia(fn (Assert $page) => $page->has('chats', 0)->where('chat', false)->where('thread', null));
    }

    public function test_a_pdf_is_sent_and_downloaded_with_its_name()
    {
        $record = $this->pair();

        $this->actingAs($this->trainerOf($record))
            ->postJson(route('messages.store', $record), [
                'attachment' => UploadedFile::fake()->create('Scheda marzo.pdf', 300, 'application/pdf'),
            ])
            ->assertCreated()
            ->assertJsonPath('message.body', null)
            ->assertJsonPath('message.attachment.name', 'Scheda marzo.pdf');

        $message = Message::query()->sole();
        $this->assertNotNull($message->attachment_path);
        Storage::disk(Message::DISK)->assertExists($message->attachment_path);

        $this->actingAs($this->clientOf($record))
            ->get(route('messages.download', ['record' => $record, 'message' => $message]))
            ->assertOk()
            ->assertDownload('Scheda marzo.pdf');
    }

    public function test_only_pdfs_up_to_10_mb_and_never_an_empty_message()
    {
        $record = $this->pair();
        $trainer = $this->trainerOf($record);

        $this->actingAs($trainer)->postJson(route('messages.store', $record), [
            'attachment' => UploadedFile::fake()->image('foto.jpg'),
        ])->assertJsonValidationErrors(['attachment' => 'Puoi allegare solo file PDF.']);

        $this->actingAs($trainer)->postJson(route('messages.store', $record), [
            'attachment' => UploadedFile::fake()->create('grande.pdf', Message::ATTACHMENT_MAX_KB + 1, 'application/pdf'),
        ])->assertJsonValidationErrors('attachment');

        $this->actingAs($trainer)->postJson(route('messages.store', $record), ['body' => '   '])
            ->assertJsonValidationErrors(['body' => 'Scrivi un messaggio o allega una foto o un PDF.']);

        $this->actingAs($trainer)->postJson(route('messages.store', $record), ['body' => str_repeat('a', Message::BODY_MAX + 1)])
            ->assertJsonValidationErrors('body');

        $this->assertSame(0, Message::query()->count());
    }

    public function test_a_photo_is_sent_shown_and_downloaded()
    {
        $record = $this->pair();

        $response = $this->actingAs($this->clientOf($record))
            ->postJson(route('messages.store', $record), [
                'body' => 'La mia colazione',
                'photo' => UploadedFile::fake()->image('IMG_0001.jpg', 1200, 900),
            ])
            ->assertCreated()
            ->assertJsonPath('message.body', 'La mia colazione')
            ->assertJsonPath('message.attachment.kind', 'photo')
            ->assertJsonPath('message.attachment.width', 1200)
            ->assertJsonPath('message.attachment.height', 900)
            ->assertJsonPath('message.attachment.expired', false);

        $message = Message::query()->sole();
        $this->assertSame(Message::KIND_PHOTO, $message->attachment_kind);
        $this->assertStringStartsWith("chat/{$message->conversation_id}/", (string) $message->attachment_path);
        Storage::disk(Message::DISK)->assertExists((string) $message->attachment_path);
        $this->assertNotNull($response->json('message.attachment.src'));

        $this->actingAs($this->trainerOf($record))
            ->get(route('messages.photo', ['record' => $record, 'message' => $message]))
            ->assertOk()
            ->assertHeader('Content-Type', 'image/jpeg');

        $this->actingAs($this->trainerOf($record))
            ->get(route('messages.download', ['record' => $record, 'message' => $message]))
            ->assertOk()
            ->assertDownload();

        $stranger = User::factory()->create();
        $this->actingAs($stranger)->get(route('messages.photo', ['record' => $record, 'message' => $message]))->assertNotFound();
    }

    public function test_a_photo_alone_shows_as_foto_in_the_list()
    {
        $record = $this->pair();
        $this->actingAs($this->clientOf($record))->postJson(route('messages.store', $record), [
            'photo' => UploadedFile::fake()->image('a.png', 400, 400),
        ])->assertCreated();

        $this->actingAs($this->trainerOf($record))
            ->get(route('trainer.clients'))
            ->assertInertia(fn (Assert $page) => $page
                ->where("chats.{$record->id}.lastMessage.text", 'Foto')
                ->where("chats.{$record->id}.lastMessage.attachment", 'photo'));
    }

    public function test_a_voice_message_is_sent_played_and_listed()
    {
        $record = $this->pair();

        $response = $this->actingAs($this->clientOf($record))
            ->postJson(route('messages.store', $record), [
                'audio' => UploadedFile::fake()->create('vocale.webm', 120, 'audio/webm'),
                'duration' => 14,
            ])
            ->assertCreated()
            ->assertJsonPath('message.body', null)
            ->assertJsonPath('message.attachment.kind', 'audio')
            ->assertJsonPath('message.attachment.duration', 14)
            ->assertJsonPath('message.attachment.expired', false);

        $message = Message::query()->sole();
        $this->assertSame(Message::KIND_AUDIO, $message->attachment_kind);
        $this->assertStringEndsWith('.webm', (string) $message->attachment_path);
        Storage::disk(Message::DISK)->assertExists((string) $message->attachment_path);
        $this->assertSame(route('messages.audio', ['record' => $record, 'message' => $message], false), $response->json('message.attachment.src'));

        $this->actingAs($this->trainerOf($record))
            ->get(route('messages.audio', ['record' => $record, 'message' => $message]))
            ->assertOk()
            ->assertHeader('Content-Type', 'audio/webm')
            ->assertHeader('Accept-Ranges', 'bytes');

        $this->actingAs($this->trainerOf($record))
            ->get(route('trainer.clients'))
            ->assertInertia(fn (Assert $page) => $page
                ->where("chats.{$record->id}.lastMessage.text", 'Messaggio vocale')
                ->where("chats.{$record->id}.lastMessage.attachment", 'audio'));

        $stranger = User::factory()->create();
        $this->actingAs($stranger)->get(route('messages.audio', ['record' => $record, 'message' => $message]))->assertNotFound();
    }

    public function test_a_voice_message_from_safari_is_saved_as_m4a()
    {
        $record = $this->pair();

        $this->actingAs($this->clientOf($record))->postJson(route('messages.store', $record), [
            'audio' => UploadedFile::fake()->create('vocale.mp4', 80, 'audio/mp4'),
            'duration' => 3,
        ])->assertCreated();

        $message = Message::query()->sole();
        $this->assertStringEndsWith('.m4a', (string) $message->attachment_path);

        $this->actingAs($this->trainerOf($record))
            ->get(route('messages.audio', ['record' => $record, 'message' => $message]))
            ->assertOk()
            ->assertHeader('Content-Type', 'audio/mp4');

        // A photo is not played.
        $this->actingAs($this->trainerOf($record))
            ->get(route('messages.photo', ['record' => $record, 'message' => $message]))
            ->assertNotFound();
    }

    public function test_a_voice_message_is_alone_short_and_really_audio()
    {
        $record = $this->pair();
        $client = $this->clientOf($record);

        $this->actingAs($client)->postJson(route('messages.store', $record), [
            'audio' => UploadedFile::fake()->create('vocale.webm', 50, 'audio/webm'),
            'duration' => 2,
            'body' => 'Ciao',
        ])->assertJsonValidationErrors(['audio' => 'Il vocale si manda da solo, senza testo né allegati.']);

        $this->actingAs($client)->postJson(route('messages.store', $record), [
            'audio' => UploadedFile::fake()->create('vocale.pdf', 50, 'application/pdf'),
            'duration' => 2,
        ])->assertJsonValidationErrors('audio');

        $this->actingAs($client)->postJson(route('messages.store', $record), [
            'audio' => UploadedFile::fake()->create('vocale.webm', Message::AUDIO_MAX_KB + 1, 'audio/webm'),
            'duration' => 2,
        ])->assertJsonValidationErrors('audio');

        $this->actingAs($client)->postJson(route('messages.store', $record), [
            'audio' => UploadedFile::fake()->create('vocale.webm', 50, 'audio/webm'),
            'duration' => Message::AUDIO_MAX_SECONDS + 1,
        ])->assertJsonValidationErrors('duration');

        $this->assertSame(0, Message::query()->count());
    }

    public function test_the_photo_of_another_conversation_is_not_found()
    {
        $record = $this->pair();
        $other = $this->pair();
        $this->actingAs($this->clientOf($other))->postJson(route('messages.store', $other), [
            'photo' => UploadedFile::fake()->image('a.jpg', 400, 400),
        ])->assertCreated();
        $message = Message::query()->sole();

        $this->actingAs($this->trainerOf($record))
            ->get(route('messages.photo', ['record' => $record, 'message' => $message]))
            ->assertNotFound();
    }

    public function test_only_jpg_or_png_photos_and_never_with_a_pdf()
    {
        $record = $this->pair();
        $trainer = $this->trainerOf($record);

        $this->actingAs($trainer)->postJson(route('messages.store', $record), [
            'photo' => UploadedFile::fake()->create('scheda.pdf', 100, 'application/pdf'),
        ])->assertJsonValidationErrors('photo');

        $this->actingAs($trainer)->postJson(route('messages.store', $record), [
            'photo' => UploadedFile::fake()->image('a.jpg'),
            'attachment' => UploadedFile::fake()->create('scheda.pdf', 100, 'application/pdf'),
        ])->assertJsonValidationErrors(['photo' => 'Manda la foto e il PDF in due messaggi.']);

        $this->actingAs($trainer)->postJson(route('messages.store', $record), [
            'photo' => UploadedFile::fake()->image('a.jpg')->size(Message::PHOTO_MAX_KB + 1),
        ])->assertJsonValidationErrors('photo');

        $this->assertSame(0, Message::query()->count());
    }

    public function test_the_attachments_expire_but_the_text_stays()
    {
        $record = $this->pair();
        $client = $this->clientOf($record);
        $this->actingAs($client)->postJson(route('messages.store', $record), [
            'body' => 'Ecco la foto',
            'photo' => UploadedFile::fake()->image('a.jpg', 400, 400),
        ]);
        $this->actingAs($client)->postJson(route('messages.store', $record), [
            'attachment' => UploadedFile::fake()->create('esami.pdf', 100, 'application/pdf'),
        ]);
        [$photo, $pdf] = Message::query()->orderBy('id')->get()->all();
        $photoPath = (string) $photo->attachment_path;

        $this->travel(Message::ATTACHMENT_DAYS - 1)->days();
        $this->artisan('messages:expire-attachments')->assertSuccessful();
        Storage::disk(Message::DISK)->assertExists($photoPath);

        $this->travel(2)->days();
        $this->artisan('messages:expire-attachments')->assertSuccessful();

        Storage::disk(Message::DISK)->assertMissing($photoPath);
        $this->assertNull($photo->fresh()?->attachment_path);
        $this->assertNull($pdf->fresh()?->attachment_path);
        $this->assertSame('Ecco la foto', $photo->fresh()?->body);

        $this->actingAs($this->trainerOf($record))
            ->getJson(route('messages.poll', ['record' => $record, 'after' => 0]))
            ->assertJsonPath('messages.0.body', 'Ecco la foto')
            ->assertJsonPath('messages.0.attachment.kind', 'photo')
            ->assertJsonPath('messages.0.attachment.expired', true)
            ->assertJsonPath('messages.0.attachment.src', null)
            ->assertJsonPath('messages.1.attachment.kind', 'pdf')
            ->assertJsonPath('messages.1.attachment.name', 'esami.pdf')
            ->assertJsonPath('messages.1.attachment.href', null);

        $this->actingAs($this->trainerOf($record))
            ->get(route('messages.photo', ['record' => $record, 'message' => $photo]))
            ->assertNotFound();
        $this->actingAs($this->trainerOf($record))
            ->get(route('messages.download', ['record' => $record, 'message' => $pdf]))
            ->assertNotFound();
    }

    public function test_the_poll_says_when_the_other_person_read()
    {
        $record = $this->pair();
        $this->actingAs($this->trainerOf($record))->postJson(route('messages.store', $record), ['body' => 'Ciao']);

        $this->actingAs($this->trainerOf($record))
            ->getJson(route('messages.poll', ['record' => $record, 'after' => 0]))
            ->assertJsonPath('otherReadAt', null);

        $this->actingAs($this->clientOf($record))->get(route('client.messages', ['con' => $record->id]));

        $this->actingAs($this->trainerOf($record))
            ->getJson(route('messages.poll', ['record' => $record, 'after' => 0]))
            ->assertJsonPath('otherReadAt', fn ($value) => is_string($value));
    }

    public function test_sending_is_throttled()
    {
        $record = $this->pair();
        $trainer = $this->trainerOf($record);

        foreach (range(1, 30) as $ignored) {
            $this->actingAs($trainer)->postJson(route('messages.store', $record), ['body' => 'Ciao'])->assertCreated();
        }

        $this->actingAs($trainer)->postJson(route('messages.store', $record), ['body' => 'Ciao'])->assertTooManyRequests();
    }

    public function test_closing_the_trainer_profile_deletes_the_messages_and_the_pdfs()
    {
        $record = $this->pair();
        $this->actingAs($this->trainerOf($record))->postJson(route('messages.store', $record), [
            'attachment' => UploadedFile::fake()->create('scheda.pdf', 100, 'application/pdf'),
        ]);
        $path = (string) Message::query()->value('attachment_path');

        app(DeleteTrainerProfile::class)->handle($record->trainerProfile);

        $this->assertSame(0, Conversation::query()->count());
        $this->assertSame(0, Message::query()->count());
        Storage::disk(Message::DISK)->assertMissing($path);
    }

    public function test_deleting_the_client_account_deletes_the_messages_and_the_pdfs()
    {
        $record = $this->pair();
        $this->actingAs($this->clientOf($record))->postJson(route('messages.store', $record), [
            'body' => 'Ecco i miei esami',
            'attachment' => UploadedFile::fake()->create('esami.pdf', 100, 'application/pdf'),
        ]);
        $path = (string) Message::query()->value('attachment_path');

        app(DeleteUser::class)->handle($this->clientOf($record));

        $this->assertSame(0, Message::query()->count());
        Storage::disk(Message::DISK)->assertMissing($path);
        // The trainer keeps their record of the client.
        $this->assertNotNull($record->fresh());
    }

    /** A new message rings the other person once every few minutes, never with its text. */
    public function test_a_new_message_sends_one_push_to_the_other_person()
    {
        Notification::fake();
        $record = $this->pair();
        $trainer = $this->trainerOf($record);
        // A phone with "Attiva le notifiche": only then there is a push to send.
        $trainer->updatePushSubscription('https://fcm.googleapis.com/fcm/send/abc', 'key', 'token', 'aes128gcm');

        $this->actingAs($this->clientOf($record))->postJson(route('messages.store', $record), ['body' => 'Domani alle 18?']);
        $this->actingAs($this->clientOf($record))->postJson(route('messages.store', $record), ['body' => 'Va bene?']);

        Notification::assertSentToTimes($trainer, MessageReceived::class, 1);
        Notification::assertNotSentTo($this->clientOf($record), MessageReceived::class);

        $notification = Notification::sent($trainer, MessageReceived::class)->first();
        $push = $notification->toWebPush($trainer)->toArray();
        $this->assertSame('Nuovo messaggio', $push['body']);
        $this->assertStringNotContainsString('Domani', json_encode($push, JSON_THROW_ON_ERROR));
        $this->assertSame(route('trainer.clients', ['con' => $record->id, 'chat' => 1]), $push['data']['url']);

        // After a while, a new message rings again.
        $this->travel(MessagesController::PUSH_EVERY_MINUTES + 1)->minutes();
        $this->actingAs($this->clientOf($record))->postJson(route('messages.store', $record), ['body' => 'Ci sei?']);
        Notification::assertSentToTimes($trainer, MessageReceived::class, 2);
    }

    /** With the conversation open the poll keeps it read: no push. */
    public function test_no_push_while_the_conversation_is_open()
    {
        Notification::fake();
        $record = $this->pair();
        $trainer = $this->trainerOf($record);
        $trainer->updatePushSubscription('https://fcm.googleapis.com/fcm/send/abc', 'key', 'token', 'aes128gcm');

        // The first message rings: the trainer wasn't in the conversation.
        $this->actingAs($this->clientOf($record))->postJson(route('messages.store', $record), ['body' => 'Ciao']);
        Notification::assertSentToTimes($trainer, MessageReceived::class, 1);

        // Later, with the conversation open (the poll reads it every few seconds): no new push.
        $this->travel(MessagesController::PUSH_EVERY_MINUTES + 1)->minutes();
        $this->actingAs($trainer)->getJson(route('messages.poll', ['record' => $record, 'after' => 0]));
        $this->actingAs($this->clientOf($record))->postJson(route('messages.store', $record), ['body' => 'Ci sei?']);

        Notification::assertSentToTimes($trainer, MessageReceived::class, 1);
    }

    /** "Online" / "Ultimo accesso": when the other person last used the site, inside the conversation. */
    public function test_the_conversation_says_when_the_other_person_was_last_active()
    {
        // A second passing between the save and the check must not matter.
        $this->freezeSecond();
        $record = $this->pair();
        $client = $this->clientOf($record);
        $client->forceFill(['last_active_at' => null])->saveQuietly();

        $this->actingAs($this->trainerOf($record))
            ->get(route('trainer.clients', ['con' => $record->id, 'chat' => 1]))
            ->assertInertia(fn (Assert $page) => $page->where('thread.otherLastActiveAt', null));

        $client->forceFill(['last_active_at' => now()->subMinutes(2)])->saveQuietly();

        $this->actingAs($this->trainerOf($record))
            ->get(route('trainer.clients', ['con' => $record->id, 'chat' => 1]))
            ->assertInertia(fn (Assert $page) => $page
                ->where('thread.otherLastActiveAt', now()->subMinutes(2)->utc()->format('Y-m-d\TH:i:s\Z')));
    }

    /** Push only: without a device or with "Messaggi" off nothing is sent. */
    public function test_the_push_of_a_message_needs_a_device_and_the_switch_on()
    {
        $record = $this->pair();
        $trainer = $this->trainerOf($record);
        $message = Conversation::query()->create(['trainer_client_id' => $record->id])
            ->messages()->create(['sender_id' => $record->user_id, 'body' => 'Ciao']);

        $this->assertSame([], (new MessageReceived($record, $message))->via($trainer));

        $trainer->updatePushSubscription('https://fcm.googleapis.com/fcm/send/abc', 'key', 'token', 'aes128gcm');
        $this->assertSame([WebPushChannel::class], (new MessageReceived($record, $message))->via($trainer->fresh()));

        $this->actingAs($trainer)->patch(route('account.notifications.update'), ['push' => ['messages' => false]]);
        $this->assertSame([], (new MessageReceived($record, $message))->via($trainer->fresh()));
    }

    public function test_the_poll_says_when_the_other_person_is_typing()
    {
        $record = $this->pair();
        $poll = route('messages.poll', ['record' => $record, 'after' => 0]);

        // Before the first message too: the conversation does not exist yet.
        $this->actingAs($this->clientOf($record))->postJson(route('messages.typing', $record))->assertNoContent();

        $this->actingAs($this->trainerOf($record))->getJson($poll)->assertJsonPath('otherTyping', true);
        // Not to the one who types.
        $this->actingAs($this->clientOf($record))->getJson($poll)->assertJsonPath('otherTyping', false);

        // It fades a few seconds after the last key.
        $this->travel(MessagesController::TYPING_SECONDS + 1)->seconds();
        $this->actingAs($this->trainerOf($record))->getJson($poll)->assertJsonPath('otherTyping', false);
    }

    public function test_sending_the_message_ends_typing()
    {
        $record = $this->pair();
        $poll = route('messages.poll', ['record' => $record, 'after' => 0]);

        $this->actingAs($this->clientOf($record))->postJson(route('messages.typing', $record));
        $this->actingAs($this->clientOf($record))->postJson(route('messages.store', $record), ['body' => 'Arrivo!'])->assertCreated();

        $this->actingAs($this->trainerOf($record))->getJson($poll)
            ->assertJsonPath('messages.0.body', 'Arrivo!')
            ->assertJsonPath('otherTyping', false);
    }

    public function test_only_the_two_people_can_say_they_are_typing()
    {
        $record = $this->pair();

        $this->actingAs(User::factory()->create())->postJson(route('messages.typing', $record))->assertNotFound();
        $this->actingAs($this->trainerOf($record))
            ->getJson(route('messages.poll', ['record' => $record, 'after' => 0]))
            ->assertJsonPath('otherTyping', false);
    }

    /** Sends as `$user` and gives the message id. */
    private function send(TrainerClient $record, User $user, array $data): int
    {
        return $this->actingAs($user)->postJson(route('messages.store', $record), $data)->assertCreated()->json('message.id');
    }

    public function test_a_reply_quotes_a_message_of_the_same_conversation()
    {
        $record = $this->pair();
        $first = $this->send($record, $this->trainerOf($record), ['body' => 'Domani alle 18?']);

        $this->actingAs($this->clientOf($record))
            ->postJson(route('messages.store', $record), ['body' => 'Sì!', 'reply_to' => $first])
            ->assertCreated()
            ->assertJsonPath('message.replyTo.id', $first)
            ->assertJsonPath('message.replyTo.mine', false)
            ->assertJsonPath('message.replyTo.text', 'Domani alle 18?');

        // A message of another conversation: refused.
        $other = $this->pair();
        $foreign = $this->send($other, $this->trainerOf($other), ['body' => 'Altro']);

        $this->actingAs($this->clientOf($record))
            ->postJson(route('messages.store', $record), ['body' => 'Sì!', 'reply_to' => $foreign])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('reply_to');
    }

    public function test_one_edits_the_text_of_their_message_for_15_minutes()
    {
        $record = $this->pair();
        $trainer = $this->trainerOf($record);
        $id = $this->send($record, $trainer, ['body' => 'Domani alle 18']);
        $since = now()->getTimestamp();

        $this->actingAs($trainer)
            ->patchJson(route('messages.update', ['record' => $record, 'message' => $id]), ['body' => 'Domani alle 19'])
            ->assertOk()
            ->assertJsonPath('message.body', 'Domani alle 19')
            ->assertJsonPath('message.canEdit', true)
            ->assertJsonPath('message.editedAt', fn ($at) => $at !== null);

        // The other side gets the change with the poll.
        $this->actingAs($this->clientOf($record))
            ->getJson(route('messages.poll', ['record' => $record, 'after' => $id, 'since' => $since]))
            ->assertJsonCount(0, 'messages')
            ->assertJsonPath('changed.0.body', 'Domani alle 19')
            ->assertJsonPath('changed.0.canEdit', false);

        // Not the other person's message.
        $this->actingAs($this->clientOf($record))
            ->patchJson(route('messages.update', ['record' => $record, 'message' => $id]), ['body' => 'No'])
            ->assertForbidden();

        $this->travel(16)->minutes();

        $this->actingAs($trainer)
            ->patchJson(route('messages.update', ['record' => $record, 'message' => $id]), ['body' => 'Troppo tardi'])
            ->assertForbidden();
        $this->assertSame('Domani alle 19', Message::query()->find($id)?->body);
    }

    public function test_delete_for_everyone_leaves_a_placeholder_and_deletes_the_file()
    {
        $record = $this->pair();
        $trainer = $this->trainerOf($record);
        $id = $this->send($record, $trainer, ['body' => 'La scheda', 'attachment' => UploadedFile::fake()->create('scheda.pdf', 100, 'application/pdf')]);
        $path = (string) Message::query()->findOrFail($id)->attachment_path;
        Storage::disk(Message::DISK)->assertExists($path);
        $since = now()->getTimestamp();

        // Only the sender.
        $this->actingAs($this->clientOf($record))
            ->deleteJson(route('messages.destroy', ['record' => $record, 'message' => $id, 'per' => 'tutti']))
            ->assertForbidden();

        $this->actingAs($trainer)
            ->deleteJson(route('messages.destroy', ['record' => $record, 'message' => $id, 'per' => 'tutti']))
            ->assertOk()
            ->assertJsonPath('message.unsent', true)
            ->assertJsonPath('message.body', null)
            ->assertJsonPath('message.attachment', null);

        Storage::disk(Message::DISK)->assertMissing($path);

        $this->actingAs($this->clientOf($record))
            ->getJson(route('messages.poll', ['record' => $record, 'after' => $id, 'since' => $since]))
            ->assertJsonPath('changed.0.unsent', true);

        $this->actingAs($this->clientOf($record))
            ->get(route('client.messages'))
            ->assertInertia(fn (Assert $page) => $page
                ->where('conversations.0.lastMessage.text', 'Messaggio eliminato')
                ->where('conversations.0.lastMessage.unsent', true)
            );
    }

    public function test_delete_for_everyone_only_within_48_hours()
    {
        $record = $this->pair();
        $trainer = $this->trainerOf($record);
        $id = $this->send($record, $trainer, ['body' => 'Ciao']);

        $this->travel(49)->hours();

        $this->actingAs($trainer)
            ->deleteJson(route('messages.destroy', ['record' => $record, 'message' => $id, 'per' => 'tutti']))
            ->assertForbidden();

        // For me it still works.
        $this->actingAs($trainer)
            ->deleteJson(route('messages.destroy', ['record' => $record, 'message' => $id, 'per' => 'me']))
            ->assertNoContent();
    }

    public function test_delete_for_me_hides_the_message_only_for_me()
    {
        $record = $this->pair();
        $trainer = $this->trainerOf($record);
        $client = $this->clientOf($record);
        $first = $this->send($record, $trainer, ['body' => 'Primo']);
        $second = $this->send($record, $trainer, ['body' => 'Secondo']);

        $this->actingAs($client)
            ->deleteJson(route('messages.destroy', ['record' => $record, 'message' => $second, 'per' => 'me']))
            ->assertNoContent();

        $this->actingAs($client)
            ->getJson(route('messages.poll', ['record' => $record, 'after' => 0]))
            ->assertJsonCount(1, 'messages')
            ->assertJsonPath('messages.0.id', $first);

        // The list shows the last one the client still sees.
        $this->actingAs($client)
            ->get(route('client.messages'))
            ->assertInertia(fn (Assert $page) => $page->where('conversations.0.lastMessage.text', 'Primo'));

        $this->actingAs($trainer)
            ->getJson(route('messages.poll', ['record' => $record, 'after' => 0]))
            ->assertJsonCount(2, 'messages');

        // Hidden: no more actions on it.
        $this->actingAs($client)
            ->deleteJson(route('messages.destroy', ['record' => $record, 'message' => $second, 'per' => 'me']))
            ->assertNotFound();
    }

    public function test_deleting_the_chat_empties_it_only_for_me()
    {
        $record = $this->pair();
        $trainer = $this->trainerOf($record);
        $client = $this->clientOf($record);
        $this->send($record, $trainer, ['body' => 'Primo']);
        $this->send($record, $client, ['body' => 'Secondo']);

        $this->actingAs($client)
            ->postJson(route('messages.clear', $record))
            ->assertNoContent();

        $this->actingAs($client)
            ->getJson(route('messages.poll', ['record' => $record, 'after' => 0]))
            ->assertJsonCount(0, 'messages');
        $this->actingAs($client)
            ->get(route('client.messages', ['con' => $record->id]))
            ->assertInertia(fn (Assert $page) => $page
                ->where('conversations.0.lastMessage', null)
                ->has('selected.messages', 0)
            );

        // The trainer still sees everything.
        $this->actingAs($trainer)
            ->getJson(route('messages.poll', ['record' => $record, 'after' => 0]))
            ->assertJsonCount(2, 'messages');

        // A new message shows again.
        $this->send($record, $trainer, ['body' => 'Terzo']);

        $this->actingAs($client)
            ->getJson(route('messages.poll', ['record' => $record, 'after' => 0]))
            ->assertJsonCount(1, 'messages')
            ->assertJsonPath('messages.0.body', 'Terzo');
    }

    public function test_a_pinned_chat_stays_on_top_only_for_who_pinned_it()
    {
        $first = $this->pair();
        $trainer = $this->trainerOf($first);
        $second = TrainerClient::query()->forceCreate([
            'trainer_profile_id' => $first->trainer_profile_id,
            'user_id' => User::factory()->create()->id,
            'name' => 'Anna Bianchi',
        ]);
        $this->send($first, $trainer, ['body' => 'Più vecchio']);
        $this->travel(1)->minutes();
        $this->send($second, $trainer, ['body' => 'Più nuovo']);

        $this->actingAs($trainer)
            ->get(route('trainer.messages'))
            ->assertInertia(fn (Assert $page) => $page
                ->where('conversations.0.recordId', $second->id)
                ->where('conversations.1.pinned', false)
            );

        $this->actingAs($trainer)
            ->postJson(route('messages.pin', $first), ['pinned' => true])
            ->assertNoContent();

        $this->actingAs($trainer)
            ->get(route('trainer.messages'))
            ->assertInertia(fn (Assert $page) => $page
                ->where('conversations.0.recordId', $first->id)
                ->where('conversations.0.pinned', true)
            );

        // The client does not see it pinned.
        $this->actingAs($this->clientOf($first))
            ->get(route('client.messages'))
            ->assertInertia(fn (Assert $page) => $page->where('conversations.0.pinned', false));

        $this->actingAs($trainer)
            ->postJson(route('messages.pin', $first), ['pinned' => false])
            ->assertNoContent();

        $this->actingAs($trainer)
            ->get(route('trainer.messages'))
            ->assertInertia(fn (Assert $page) => $page->where('conversations.0.recordId', $second->id));
    }

    public function test_a_chat_without_messages_can_be_pinned()
    {
        $record = $this->pair();
        $client = $this->clientOf($record);

        $this->actingAs($client)
            ->postJson(route('messages.pin', $record), ['pinned' => true])
            ->assertNoContent();

        $this->actingAs($client)
            ->get(route('client.messages'))
            ->assertInertia(fn (Assert $page) => $page
                ->where('conversations.0.pinned', true)
                ->where('conversations.0.lastMessage', null)
                ->where('conversations.0.unread', false)
            );
    }

    public function test_others_cannot_edit_delete_or_clear()
    {
        $record = $this->pair();
        $id = $this->send($record, $this->trainerOf($record), ['body' => 'Ciao']);
        $stranger = User::factory()->create();

        $this->actingAs($stranger)
            ->patchJson(route('messages.update', ['record' => $record, 'message' => $id]), ['body' => 'No'])
            ->assertNotFound();
        $this->actingAs($stranger)
            ->deleteJson(route('messages.destroy', ['record' => $record, 'message' => $id, 'per' => 'me']))
            ->assertNotFound();
        $this->actingAs($stranger)
            ->postJson(route('messages.clear', $record))
            ->assertNotFound();
        $this->actingAs($stranger)
            ->postJson(route('messages.pin', $record), ['pinned' => true])
            ->assertNotFound();

        // A message of another conversation through this one: not found.
        $other = $this->pair();
        $foreign = $this->send($other, $this->trainerOf($other), ['body' => 'Altro']);

        $this->actingAs($this->trainerOf($record))
            ->deleteJson(route('messages.destroy', ['record' => $record, 'message' => $foreign, 'per' => 'tutti']))
            ->assertNotFound();
    }
}
