<?php

namespace Tests\Feature;

use App\Enums\TrainerReviewDecision;
use App\Models\GymProfileReview;
use App\Models\TrainerProfileReview;
use App\Models\User;
use App\Notifications\ConfirmNewEmail;
use App\Notifications\GymProfileDecided;
use App\Notifications\TrainerProfileDecided;
use App\Notifications\Welcome;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Symfony\Component\Finder\Finder;
use Tests\TestCase;

/** The team's decision on a profile: bell and push, never an email. */
class ProfileDecisionNotificationsTest extends TestCase
{
    use RefreshDatabase;

    public function test_the_trainer_decisions()
    {
        $user = User::factory()->create();
        $texts = fn (TrainerReviewDecision $decision) => (new TrainerProfileDecided(
            (new TrainerProfileReview)->forceFill(['decision' => $decision]),
            'https://example.test/trainer/giulia',
        ))->toArray($user);

        $this->assertSame([
            'title' => 'Il tuo profilo è online',
            'body' => 'Ora compari nella ricerca di MioPersonal e i clienti possono prenotarti.',
            'url' => '/trainer/giulia',
        ], $texts(TrainerReviewDecision::Approved));
        $this->assertSame('Manca poco: sistema il tuo profilo', $texts(TrainerReviewDecision::Changes)['title']);
        $this->assertSame(parse_url(route('trainer.register'), PHP_URL_PATH), $texts(TrainerReviewDecision::Changes)['url']);
        $this->assertSame('Non possiamo pubblicare il tuo profilo', $texts(TrainerReviewDecision::Rejected)['title']);
        // The team's message is in the notice at the top of the trainer area.
        $this->assertSame(parse_url(route('trainer.today'), PHP_URL_PATH), $texts(TrainerReviewDecision::Rejected)['url']);
    }

    public function test_the_gym_decisions()
    {
        $user = User::factory()->create();
        $texts = fn (TrainerReviewDecision $decision) => (new GymProfileDecided(
            (new GymProfileReview)->forceFill(['decision' => $decision]),
            'https://example.test/palestra/fit',
        ))->toArray($user);

        $this->assertSame('La tua palestra è online', $texts(TrainerReviewDecision::Approved)['title']);
        $this->assertSame('Manca poco: sistema il profilo della palestra', $texts(TrainerReviewDecision::Changes)['title']);
        $this->assertSame('Il profilo della palestra non è stato approvato', $texts(TrainerReviewDecision::Rejected)['title']);
    }

    public function test_no_decision_is_emailed()
    {
        $user = User::factory()->create();
        $review = (new TrainerProfileReview)->forceFill(['decision' => TrainerReviewDecision::Approved]);

        $this->assertSame(['database'], (new TrainerProfileDecided($review, 'https://example.test'))->via($user));
    }

    /** The only emails to the users: confirm the address, reset the password (Laravel's), the welcome and "Conferma la nuova email". */
    public function test_no_notification_but_the_welcome_has_an_email()
    {
        $files = Finder::create()->files()->in(app_path('Notifications'))->depth(0)->name('*.php');

        foreach ($files as $file) {
            $class = 'App\\Notifications\\'.$file->getBasename('.php');

            $this->assertSame(
                in_array($class, [Welcome::class, ConfirmNewEmail::class], true),
                method_exists($class, 'toMail'),
                "{$class} must not send an email.",
            );
        }
    }
}
