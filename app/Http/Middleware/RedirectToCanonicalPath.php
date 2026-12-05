<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * One address per page, for search engines: "/personal-trainer/milano/" and
 * "/personal-trainer/Milano" go (301) to "/personal-trainer/milano". Laravel
 * answers both with the same page, which Google would count as duplicates.
 *
 * Only reading requests (GET, HEAD), the query stays. Lowercase only under
 * /personal-trainer/, where every slug is lowercase: other paths hold tokens
 * with capitals (the invitations, the password reset).
 */
class RedirectToCanonicalPath
{
    private const LOWERCASE_PREFIX = '/personal-trainer/';

    public function handle(Request $request, Closure $next): Response
    {
        if (! $request->isMethod('GET') && ! $request->isMethod('HEAD')) {
            return $next($request);
        }

        $path = $request->getPathInfo();
        $canonical = $path === '/' ? $path : rtrim($path, '/');

        if (str_starts_with($canonical, self::LOWERCASE_PREFIX)) {
            $canonical = strtolower($canonical);
        }

        if ($canonical === $path || $canonical === '') {
            return $next($request);
        }

        $query = $request->getQueryString();

        return redirect()->to($request->getSchemeAndHttpHost().$request->getBaseUrl().$canonical.($query === null ? '' : '?'.$query), 301);
    }
}
