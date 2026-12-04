<?php

namespace Tests\Feature;

use App\Enums\AdminRole;
use App\Enums\UserRole;
use App\Models\AdminActivity;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

/** The roles of the team in /admin (App\Enums\AdminRole, AdminPermission, EnsureAdminCan). */
class AdminRolesTest extends TestCase
{
    use RefreshDatabase;

    /**
     * Page => the roles that open it.
     *
     * @return array<string, list<AdminRole>>
     */
    private function pages(): array
    {
        $all = AdminRole::cases();
        $numbers = [AdminRole::SuperAdmin, AdminRole::Admin, AdminRole::Analyst];
        $people = [AdminRole::SuperAdmin, AdminRole::Admin, AdminRole::Support];
        $admins = [AdminRole::SuperAdmin, AdminRole::Admin];

        return [
            'admin.overview' => $all,
            'admin.settings' => $all,
            'admin.analytics' => $numbers,
            'admin.stats' => $numbers,
            'admin.financials' => $numbers,
            'admin.api.analytics' => $numbers,
            'admin.users' => $people,
            'admin.trainers' => $people,
            'admin.bookings' => $people,
            'admin.messages' => $people,
            'admin.problems' => $people,
            'admin.reports' => $people,
            'admin.reviews' => $people,
            'admin.verification' => $admins,
            'admin.catalog' => $admins,
            'admin.audit' => $admins,
        ];
    }

    public function test_each_role_opens_only_its_pages()
    {
        foreach (AdminRole::cases() as $role) {
            $this->actingAs(User::factory()->admin($role)->create());

            foreach ($this->pages() as $route => $roles) {
                $expected = in_array($role, $roles, true) ? 200 : 403;
                $this->assertSame($expected, $this->get(route($route))->status(), "{$role->value} on {$route}");
            }
        }
    }

    public function test_an_admin_without_a_role_opens_nothing()
    {
        $this->actingAs(User::factory()->create(['role' => UserRole::Admin]));

        $this->get(route('admin.overview'))->assertForbidden();
        $this->get(route('admin.settings'))->assertForbidden();
    }

    public function test_the_pages_get_the_role_and_its_permissions_and_no_badges_it_cannot_open()
    {
        $this->actingAs(User::factory()->admin(AdminRole::Analyst)->create());

        $this->get(route('admin.overview'))
            ->assertInertia(fn (Assert $page) => $page
                ->where('adminArea.role', 'analyst')
                ->where('adminArea.roleLabel', 'Analista')
                ->where('adminArea.permissions', ['overview.view', 'analytics.view', 'financials.view'])
                ->where('adminArea.unreadMessages', 0)
                // No names in the team's log for an analyst.
                ->has('activity', 0)
            );
    }

    public function test_support_handles_people_but_cannot_suspend_or_delete()
    {
        $this->actingAs(User::factory()->admin(AdminRole::Support)->create());
        $client = User::factory()->create();

        $this->post(route('admin.users.suspend', $client))->assertForbidden();
        $this->post(route('admin.users.deletion.schedule', $client))->assertForbidden();
        $this->assertNull($client->fresh()->suspended_at);
    }

    public function test_an_admin_suspends_but_cannot_change_the_roles()
    {
        $this->actingAs(User::factory()->admin(AdminRole::Admin)->create());
        $client = User::factory()->create();
        $support = User::factory()->admin(AdminRole::Support)->create();

        $this->post(route('admin.users.suspend', $client))->assertRedirect();
        $this->assertNotNull($client->fresh()->suspended_at);

        $this->patch(route('admin.team.role', $support), ['admin_role' => 'super_admin'])->assertForbidden();
        $this->assertSame(AdminRole::Support, $support->fresh()->admin_role);
    }

    public function test_a_super_admin_changes_a_role_and_it_is_logged()
    {
        $this->actingAs(User::factory()->admin()->create(['name' => 'Giulia Team']));
        $member = User::factory()->admin(AdminRole::Support)->create(['name' => 'Luca Neri']);

        $this->from(route('admin.settings'))
            ->patch(route('admin.team.role', $member), ['admin_role' => 'analyst'])
            ->assertRedirect(route('admin.settings'));

        $this->assertSame(AdminRole::Analyst, $member->fresh()->admin_role);
        $line = AdminActivity::sole();
        $this->assertSame('team.role_changed', $line->action);
        $this->assertSame('Ruolo di Luca Neri: Assistenza → Analista', $line->description);
        // Counts from the next click: no more users for an analyst.
        $this->actingAs($member->fresh())->get(route('admin.users'))->assertForbidden();
    }

    public function test_nobody_changes_their_own_role()
    {
        $me = User::factory()->admin()->create();
        User::factory()->admin()->create();

        $this->actingAs($me)->patch(route('admin.team.role', $me), ['admin_role' => 'analyst'])->assertForbidden();

        $this->assertSame(AdminRole::SuperAdmin, $me->fresh()->admin_role);
    }

    public function test_a_super_admin_demoted_by_another_loses_the_team_at_once()
    {
        // A super admin can only act on another one, so there are always two: the check on
        // "the last super admin" is the guard against two demotions at the same time.
        $first = User::factory()->admin()->create();
        $second = User::factory()->admin()->create();

        $this->actingAs($first)->patch(route('admin.team.role', $second), ['admin_role' => 'admin'])->assertSessionHasNoErrors();

        $this->actingAs($second->fresh())->patch(route('admin.team.role', $first), ['admin_role' => 'admin'])->assertForbidden();
        $this->assertSame(AdminRole::SuperAdmin, $first->fresh()->admin_role);
    }

    public function test_the_role_is_validated_and_only_the_team_can_get_one()
    {
        $this->actingAs(User::factory()->admin()->create());
        $member = User::factory()->admin(AdminRole::Support)->create();
        $client = User::factory()->create();

        $this->patch(route('admin.team.role', $member), ['admin_role' => 'owner'])->assertSessionHasErrors('admin_role');
        $this->patch(route('admin.team.role', $member), [])->assertSessionHasErrors('admin_role');
        // From the web nobody joins the team.
        $this->patch(route('admin.team.role', $client), ['admin_role' => 'admin'])->assertNotFound();
        $this->assertSame(UserRole::Client, $client->fresh()->role);
        $this->assertNull($client->fresh()->admin_role);
    }

    public function test_the_admin_role_is_not_fillable()
    {
        $user = new User(['first_name' => 'Mario', 'email' => 'mario@example.com', 'admin_role' => 'super_admin']);

        $this->assertNull($user->admin_role);
    }

    public function test_the_admin_grant_command_gives_a_role()
    {
        $user = User::factory()->create(['email' => 'team@example.com']);

        $this->artisan('admin:grant', ['email' => 'team@example.com', '--role' => 'analyst'])->assertSuccessful();

        $this->assertSame(AdminRole::Analyst, $user->fresh()->admin_role);
        $this->assertSame('team.granted', AdminActivity::sole()->action);
        $this->assertSame('Server', AdminActivity::sole()->toRow()['adminName']);
    }

    public function test_the_admin_grant_command_gives_admin_by_default_and_refuses_unknown_roles()
    {
        $user = User::factory()->create(['email' => 'team@example.com']);

        $this->artisan('admin:grant', ['email' => 'team@example.com', '--role' => 'owner'])->assertFailed();
        $this->assertFalse($user->fresh()->isAdmin());

        $this->artisan('admin:grant', ['email' => 'team@example.com'])->assertSuccessful();
        $this->assertSame(AdminRole::Admin, $user->fresh()->admin_role);
    }
}
