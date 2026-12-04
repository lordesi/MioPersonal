<?php

namespace App\Http\Controllers\Admin;

use App\Enums\AdminPermission;
use App\Enums\AdminRole;
use App\Enums\UserRole;
use App\Http\Controllers\Admin\Concerns\BuildsAdminArea;
use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

/**
 * "Impostazioni": the team (the admin accounts) with their roles, what each
 * role can do, and "Cambia ruolo" for a super admin (AdminTeamController).
 * The "Registro attività" has its own page (AdminAuditLogController). The
 * defaults (hours to confirm, free cancellation) are still fixed in the code.
 */
class AdminSettingsController extends Controller
{
    use BuildsAdminArea;

    public function __invoke(Request $request): Response
    {
        /** @var User $me */
        $me = $request->user();

        return Inertia::render('admin/settings', [
            'adminArea' => $this->adminArea(),
            'canManageTeam' => $me->adminCan(AdminPermission::ManageTeam),
            'team' => User::query()
                ->where('role', UserRole::Admin)
                // `name` is not a column (User::name() joins first and last name).
                ->orderBy('first_name')
                ->orderBy('last_name')
                ->get()
                ->map(fn (User $admin) => [
                    'id' => $admin->id,
                    'name' => $admin->name,
                    'email' => $admin->email,
                    'role' => $admin->admin_role?->value,
                    'isMe' => $admin->is($me),
                    'lastActiveAt' => $admin->last_active_at?->toIso8601ZuluString(),
                ])->all(),
            'roles' => array_map(fn (AdminRole $role) => [
                'value' => $role->value,
                'label' => $role->label(),
                'description' => $role->description(),
                'permissions' => array_map(fn (AdminPermission $permission) => $permission->value, $role->permissions()),
            ], AdminRole::cases()),
        ]);
    }
}
