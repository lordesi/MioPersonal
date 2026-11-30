<?php

namespace App\Http\Middleware;

use App\Models\User;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\Response;

/**
 * A push opened on the phone (public/sw.js opens its page with
 * `?notifica=<id>`): the same notification in the bell becomes read, then
 * the page opens again without the parameter.
 */
class MarkNotificationRead
{
    public const PARAMETER = 'notifica';

    /**
     * @param  Closure(Request): (Response)  $next
     */
    public function handle(Request $request, Closure $next): Response
    {
        $id = $request->query(self::PARAMETER);

        if (! $request->isMethod('GET') || ! is_string($id)) {
            return $next($request);
        }

        $user = $request->user();

        if ($user instanceof User && Str::isUuid($id)) {
            $user->unreadNotifications()->whereKey($id)->update(['read_at' => now()]);
        }

        $query = $request->query();
        unset($query[self::PARAMETER]);

        return redirect()->to($request->url().($query === [] ? '' : '?'.http_build_query($query)));
    }
}
