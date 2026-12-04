<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Admin\Concerns\BuildsAdminArea;
use App\Http\Controllers\Controller;
use App\Support\Admin\AnalyticsMetrics;
use App\Support\Admin\Period;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

/** "Analisi": the behaviour of the marketplace in a period (App\Support\Admin\AnalyticsMetrics). */
class AdminAnalyticsController extends Controller
{
    use BuildsAdminArea;

    public function __invoke(Request $request): Response
    {
        return Inertia::render('admin/analytics', [
            'adminArea' => $this->adminArea(),
            'analytics' => (new AnalyticsMetrics(Period::fromRequest($request)))->all(),
        ]);
    }
}
