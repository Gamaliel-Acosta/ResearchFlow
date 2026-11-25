<?php

use App\Http\Controllers\Api\Admin\InstitutionController;
use App\Http\Controllers\Api\Admin\UserManagementController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\CoordinatorEvaluationController;
use App\Http\Controllers\Api\EvaluationAssignmentController;
use App\Http\Controllers\Api\EvaluationRubricController;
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

    Route::get('/evaluation-rubrics/active', [EvaluationRubricController::class, 'active'])
        ->middleware('role:evaluator');

    Route::prefix('evaluator')
        ->middleware('role:evaluator')
        ->group(function () {
            Route::get('/assignments', [EvaluationAssignmentController::class, 'index']);
            Route::get('/assignments/{assignment}', [EvaluationAssignmentController::class, 'show']);
            Route::get('/assignments/{assignment}/evaluation', [EvaluationAssignmentController::class, 'showEvaluation']);
            Route::put('/assignments/{assignment}/evaluation', [EvaluationAssignmentController::class, 'updateEvaluation']);
            Route::post('/assignments/{assignment}/evaluation/submit', [EvaluationAssignmentController::class, 'submitEvaluation']);
        });

    Route::get(
        '/proposals/{proposal}/feedback',
        [CoordinatorEvaluationController::class, 'feedback']
    );

    Route::prefix('proposals/{proposal}/revisions/{revision}')
        ->middleware('role:coordinator')
        ->group(function () {
            Route::get('/assignments', [EvaluationAssignmentController::class, 'indexForCoordinator']);
            Route::post('/assignments', [EvaluationAssignmentController::class, 'assign']);
            Route::get('/evaluations', [CoordinatorEvaluationController::class, 'evaluations']);
            Route::get('/decisions', [CoordinatorEvaluationController::class, 'decisions']);
            Route::post('/decision', [CoordinatorEvaluationController::class, 'decide']);
        });

    Route::delete(
        '/coordinator/assignments/{assignment}',
        [EvaluationAssignmentController::class, 'cancel']
    )->middleware('role:coordinator');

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
            Route::get('/institutions', [InstitutionController::class, 'index']);
            Route::post('/institutions', [InstitutionController::class, 'store']);
            Route::patch('/institutions/{institution}', [InstitutionController::class, 'update']);
            Route::post(
                '/institutions/{institution}/coordinators',
                [InstitutionController::class, 'assignCoordinator']
            );
            Route::get(
                '/coordinators/{coordinator}/institutions',
                [InstitutionController::class, 'coordinatorInstitutions']
            );
            Route::delete(
                '/institutions/{institution}/coordinators/{coordinator}',
                [InstitutionController::class, 'revokeCoordinator']
            );
            Route::patch(
                '/proposals/{proposal}/institution',
                [InstitutionController::class, 'assignProposalInstitution']
            );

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
