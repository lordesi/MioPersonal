<?php

namespace Tests\Feature\Auth;

use App\Enums\UserRole;
use App\Models\User;
use App\Notifications\Welcome;
use Illuminate\Auth\Events\Registered;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Mail\Mailer;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\URL;
use Tests\TestCase;

/** "Benvenuto su MioPersonal": once the email is confirmed, never before. */
class WelcomeMailTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        Notification::fake();
    }

    public function test_it_is_sent_once_the_email_is_confirmed()
    {
        $user = User::factory()->unverified()->create();

        event(new Registered($user));
        Notification::assertNotSentTo($user, Welcome::class);

        $this->actingAs($user)->get(URL::temporarySignedRoute(
            'verification.verify',
            now()->addMinutes(60),
            ['id' => $user->id, 'hash' => sha1($user->email)],
        ));

        Notification::assertSentToTimes($user, Welcome::class, 1);
    }

    public function test_an_email_already_confirmed_gets_it_at_the_sign_up()
    {
        // As "Continua con Google": Google has confirmed the address.
        $user = User::factory()->create();

        event(new Registered($user));

        Notification::assertSentToTimes($user, Welcome::class, 1);
    }

    public function test_it_is_only_an_email_with_the_layout_and_a_text_version()
    {
        $user = User::factory()->create(['first_name' => 'Giorgio']);
        $mail = (new Welcome)->toMail($user);
        $html = (string) $mail->render();

        $this->assertSame(['mail'], (new Welcome)->via($user));
        $this->assertSame('Ti diamo il benvenuto su MioPersonal', $mail->subject);
        $this->assertStringContainsString('mp-card', $html);
        $this->assertStringContainsString('Ciao Giorgio!', $html);
        $this->assertStringContainsString(route('trainers.search'), $html);

        $text = app(Mailer::class)->render(['text' => $mail->view[1]], $mail->data());
        $this->assertStringContainsString('Cerca un trainer:', $text);
    }

    public function test_a_trainer_is_sent_to_the_trainer_area()
    {
        $trainer = User::factory()->create(['role' => UserRole::Trainer]);

        $this->assertStringContainsString(route('trainer.today'), (string) (new Welcome)->toMail($trainer)->render());
    }
}
