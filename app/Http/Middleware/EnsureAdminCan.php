<?php

namespace App\Http\Middleware;

use App\Enums\AdminPermission;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * `admin.can:users.manage`: the member of the team must have that permission
 * (AdminPermission), checked at every request, so a role changed in
 * "Impostazioni" counts from the next click. Otherwise a 403.
 */
class EnsureAdminCan
{
    /**
     * @param  Closure(Request): (Response)  $next
     */
    public function handle(Request $request, Closure $next, string $permission): Response
    {
        abort_unless($request->user()?->adminCan(AdminPermission::from($permission)) === true, 403);

        return $next($request);
    }
}
