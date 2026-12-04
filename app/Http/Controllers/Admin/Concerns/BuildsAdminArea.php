<?php

namespace App\Http\Controllers\Admin\Concerns;

use App\Enums\AdminPermission;
use App\Enums\TrainerProfileStatus;
use App\Models\ContactMessage;
use App\Models\GymProfile;
use App\Models\ProblemReport;
use App\Models\Report;
use App\Models\TrainerProfile;
use App\Models\User;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;

/**
 * What every admin page sends: the menu badges and what the member of the
 * team can do (the menu and the buttons hide the rest; the routes check it
 * again with `admin.can`).
 */
trait BuildsAdminArea
{
    /**
     * The badges of the admin menu, sent by every admin page. "Segnalazioni":
     * the contents reported and not checked yet (one per content). A badge
     * the member can't open is 0.
     *
     * @return array{verificationCount: int, gymVerificationCount: int, unreadMessages: int, openProblems: int, openReports: int, role: string|null, roleLabel: string|null, permissions: list<string>}
     */
    private function adminArea(): array
    {
        /** @var User|null $user */
        $user = Auth::user();
        $can = fn (AdminPermission $permission) => $user?->adminCan($permission) === true;
        $role = $user?->adminRole();

        return [
            'verificationCount' => $can(AdminPermission::VerifyProfiles) ? TrainerProfile::where('status', TrainerProfileStatus::Review)->count() : 0,
            'gymVerificationCount' => $can(AdminPermission::VerifyProfiles) ? GymProfile::where('status', TrainerProfileStatus::Review)->count() : 0,
            'unreadMessages' => $can(AdminPermission::Support) ? ContactMessage::unread()->count() : 0,
            // "Problemi segnalati" not solved yet.
            'openProblems' => $can(AdminPermission::Support) ? ProblemReport::open()->count() : 0,
            'openReports' => ! $can(AdminPermission::Moderate) ? 0 : DB::query()
                ->fromSub(Report::open()->select(['reportable_type', 'reportable_id'])->distinct(), 'reported')
                ->count(),
            'role' => $role?->value,
            'roleLabel' => $role?->label(),
            'permissions' => $role === null ? [] : array_map(fn (AdminPermission $permission) => $permission->value, $role->permissions()),
        ];
    }
}
