import { usePage } from '@inertiajs/react';
import type { AdminAreaData, AdminPermission } from '@/types';

/**
 * What the member of the team can do (App\Enums\AdminPermission), from the
 * `adminArea` every admin page receives. Only to hide menus and buttons:
 * the server checks every request again.
 */
export function useAdminCan(): (permission: AdminPermission) => boolean {
    const { adminArea } = usePage<{ adminArea?: AdminAreaData }>().props;
    const permissions = adminArea?.permissions ?? [];

    return (permission) => permissions.includes(permission);
}
