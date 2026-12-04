<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Admin\Concerns\BuildsAdminArea;
use App\Http\Controllers\Controller;
use App\Support\Admin\FinancialMetrics;
use App\Support\Admin\Period;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

/** "Finanze": GMV, revenue, commissions and refunds in a period (App\Support\Admin\FinancialMetrics). */
class AdminFinancialsController extends Controller
{
    use BuildsAdminArea;

    public function __invoke(Request $request): Response
    {
        return Inertia::render('admin/financials', [
            'adminArea' => $this->adminArea(),
            'financials' => (new FinancialMetrics(Period::fromRequest($request)))->all(),
        ]);
    }
}
