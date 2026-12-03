<?php

use App\Http\Controllers\Api\CatalogController;
use Illuminate\Support\Facades\Route;

// The catalog, public and read only (see CatalogController). Prefix /api, group "api".
Route::middleware('throttle:catalog-api')->name('api.')->group(function (): void {
    Route::get('disciplines', [CatalogController::class, 'disciplines'])->name('disciplines');
    Route::get('goals', [CatalogController::class, 'goals'])->name('goals');
    Route::get('municipalities', [CatalogController::class, 'municipalities'])->name('municipalities');
    Route::get('municipalities/nearest', [CatalogController::class, 'nearestMunicipality'])->name('nearest-municipality');
});
