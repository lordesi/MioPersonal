<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Support\Admin\AnalyticsMetrics;
use App\Support\Admin\FinancialMetrics;
use App\Support\Admin\OverviewMetrics;
use App\Support\Admin\Period;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * The same numbers of "Panoramica", "Analisi" and "Finanze" as JSON, for the
 * team's own tools (a spreadsheet, a script): same session, same
 * permissions and the same ?periodo=… of the pages. Never cached by the browser.
 */
class AdminMetricsApiController extends Controller
{
    public function overview(Request $request): JsonResponse
    {
        return $this->json((new OverviewMetrics(Period::fromRequest($request)))->all());
    }

    public function analytics(Request $request): JsonResponse
    {
        return $this->json((new AnalyticsMetrics(Period::fromRequest($request)))->all());
    }

    public function financials(Request $request): JsonResponse
    {
        return $this->json((new FinancialMetrics(Period::fromRequest($request)))->all());
    }

    /**
     * @param  array<string, mixed>  $data
     */
    private function json(array $data): JsonResponse
    {
        return response()->json(['data' => $data])->header('Cache-Control', 'no-store, private');
    }
}
