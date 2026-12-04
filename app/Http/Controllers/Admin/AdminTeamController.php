<?php

namespace App\Http\Controllers\Admin;

use App\Enums\AdminRole;
use App\Enums\UserRole;
use App\Http\Controllers\Controller;
use App\Models\AdminActivity;
use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

/**
 * "Cambia ruolo" of Admin · Impostazioni, only for a super admin
 * (`admin.can:team.manage`). Who joins the team is still decided on the
 * server (`php artisan admin:grant`): from the web nobody becomes an admin.
 * Against escalation: never one's own role (a super admin can't lock
 * themselves out, nor anyone raise themselves), and the last super admin
 * stays one.
 */
class AdminTeamController extends Controller
{
    public function updateRole(Request $request, User $user): RedirectResponse
    {
        abort_unless($user->role === UserRole::Admin, 404);
        abort_if($user->is($request->user()), 403, 'Non puoi cambiare il tuo ruolo.');

        $data = $request->validate([
            'admin_role' => ['required', 'string', Rule::enum(AdminRole::class)],
        ]);
        $role = AdminRole::from($data['admin_role']);
        $before = $user->admin_role;

        if ($before === $role) {
            return back();
        }

        DB::transaction(function () use ($user, $role, $before) {
            // Locked: two super admins demoting each other at once can't leave none.
            // The rows are read and counted here: PostgreSQL refuses FOR UPDATE with count(*).
            $superAdmins = User::query()
                ->where('role', UserRole::Admin)
                ->where('admin_role', AdminRole::SuperAdmin)
                ->lockForUpdate()
                ->get(['id']);

            if ($before === AdminRole::SuperAdmin && count($superAdmins) <= 1) {
                throw ValidationException::withMessages(['admin_role' => 'Serve almeno un super admin nel team.']);
            }

            $user->forceFill(['admin_role' => $role])->save();

            AdminActivity::log('team.role_changed', $user, "Ruolo di {$user->name}: ".($before?->label() ?? 'nessuno')." → {$role->label()}");
        });

        Inertia::flash('toast', ['type' => 'success', 'message' => "{$user->name} ora è {$role->label()}."]);

        return back();
    }
}
