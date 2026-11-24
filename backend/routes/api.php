<?php

use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\Admin\UserManagementController;
use App\Http\Controllers\Api\ProposalController;
use App\Http\Controllers\Api\ProposalRevisionController;
use Illuminate\Support\Facades\Route;

Route::post('/login', [AuthController::class, 'login']);

Route::middleware([
    'auth:sanctum',
    'session.version',
])->group(function () {
    Route::post('/logout', [AuthController::class, 'logout']);

    Route::get('/me', [AuthController::class, 'me']);

    Route::get('/proposals', [ProposalController::class, 'index']);
    Route::post('/proposals', [ProposalController::class, 'store']);
    Route::get('/proposals/{proposal}', [ProposalController::class, 'show']);
    Route::patch('/proposals/{proposal}', [ProposalController::class, 'update']);
    Route::get('/proposals/{proposal}/status', [ProposalController::class, 'status']);

    Route::get(
        '/proposals/{proposal}/revisions',
        [ProposalRevisionController::class, 'index']
    );
    Route::post(
        '/proposals/{proposal}/revisions',
        [ProposalRevisionController::class, 'store']
    );
    Route::get(
        '/proposals/{proposal}/revisions/{revision}',
        [ProposalRevisionController::class, 'show']
    );
    Route::post(
        '/proposals/{proposal}/revisions/{revision}/submit',
        [ProposalRevisionController::class, 'submit']
    );
    Route::post(
        '/proposals/{proposal}/revisions/{revision}/correction',
        [ProposalRevisionController::class, 'correction']
    );
    Route::post(
        '/proposals/{proposal}/submit',
        [ProposalRevisionController::class, 'submitAlias']
    );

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
