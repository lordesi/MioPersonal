<?php

namespace Tests\Feature\Auth;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\RateLimiter;
use Tests\TestCase;

class AuthenticationTest extends TestCase
{
    use RefreshDatabase;

    public function test_login_screen_can_be_rendered()
    {
        $response = $this->get(route('login'));

        $response->assertOk();
    }

    public function test_users_can_authenticate_using_the_login_screen()
    {
        $user = User::factory()->create();

        $response = $this->post(route('login.store'), [
            'email' => $user->email,
            'password' => 'password',
        ]);

        $this->assertAuthenticated();
        $response->assertRedirect(route('dashboard', absolute: false));
    }

    public function test_after_logging_in_from_the_tab_bar_each_one_lands_in_their_area()
    {
        // "Accedi" and "Preferiti" of the guest's tab bar open the login page.
        foreach ([[User::factory()->create(), 'client.home'], [User::factory()->trainer()->create(), 'trainer.today']] as [$user, $home]) {
            $this->get(route('login'));
            $this->post(route('login.store'), ['email' => $user->email, 'password' => 'password'])
                ->assertRedirect(route('dashboard', absolute: false));
            $this->get(route('dashboard'))->assertRedirect(route($home));

            $this->post(route('logout'));
        }
    }

    public function test_remember_me_sets_the_remember_cookie()
    {
        $user = User::factory()->create();

        // The checkbox sends "on", as a ticked Radix Checkbox inside a form does.
        $response = $this->post(route('login.store'), [
            'email' => $user->email,
            'password' => 'password',
            'remember' => 'on',
        ]);

        $this->assertAuthenticated();
        $response->assertCookie(Auth::guard()->getRecallerName());
        $this->assertNotNull($user->refresh()->remember_token);
    }

    public function test_without_remember_me_there_is_no_remember_cookie()
    {
        $user = User::factory()->create();

        $response = $this->post(route('login.store'), [
            'email' => $user->email,
            'password' => 'password',
        ]);

        $this->assertAuthenticated();
        $response->assertCookieMissing(Auth::guard()->getRecallerName());
    }

    public function test_users_can_not_authenticate_with_invalid_password()
    {
        $user = User::factory()->create();

        $this->post(route('login.store'), [
            'email' => $user->email,
            'password' => 'wrong-password',
        ]);

        $this->assertGuest();
    }

    public function test_users_can_logout()
    {
        $user = User::factory()->create();

        $response = $this->actingAs($user)->post(route('logout'));

        $response->assertRedirect(route('home'));

        $this->assertGuest();
    }

    public function test_users_are_rate_limited()
    {
        $user = User::factory()->create();

        RateLimiter::increment(md5('login'.implode('|', [$user->email, '127.0.0.1'])), amount: 5);

        $response = $this->post(route('login.store'), [
            'email' => $user->email,
            'password' => 'wrong-password',
        ]);

        $response->assertTooManyRequests();
    }

    /** Many addresses trying passwords on one account: 30 an hour, then it stops. */
    public function test_one_email_is_limited_from_any_address()
    {
        $user = User::factory()->create();

        RateLimiter::increment(md5('login'.'email|'.$user->email), amount: 30);

        $this->withServerVariables(['REMOTE_ADDR' => '10.0.0.9'])
            ->post(route('login.store'), ['email' => $user->email, 'password' => 'wrong-password'])
            ->assertTooManyRequests();

        // Another account from the same address is not affected.
        $other = User::factory()->create();
        $this->withServerVariables(['REMOTE_ADDR' => '10.0.0.9'])
            ->post(route('login.store'), ['email' => $other->email, 'password' => 'password'])
            ->assertRedirect();
        $this->assertAuthenticatedAs($other);
    }
}
