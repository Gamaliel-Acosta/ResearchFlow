<?php

use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\Admin\UserManagementController;
use Illuminate\Support\Facades\Route;

Route::post('/login', [AuthController::class, 'login']);

Route::middleware([
    'auth:sanctum',
    'session.version',
])->group(function () {
    Route::post('/logout', [AuthController::class, 'logout']);

    Route::get('/me', [AuthController::class, 'me']);

    // Rutas exclusivas para administradores.
    Route::prefix('admin')
        ->middleware('role:admin')
        ->group(function () {
            Route::get('/users', [UserManagementController::class, 'index']);
            Route::post('/users', [UserManagementController::class, 'store']);

            Route::patch('/users/{user}/roles', [
                UserManagementController::class,
                'updateRoles',
            ]);

            Route::patch('/users/{user}/status', [
                UserManagementController::class,
                'updateStatus',
            ]);
        });
});
