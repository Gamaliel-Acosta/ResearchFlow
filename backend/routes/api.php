<?php

use App\Http\Controllers\Api\Admin\InstitutionController;
use App\Http\Controllers\Api\Admin\UserManagementController;
use App\Http\Controllers\Api\AI\AssistantController;
use App\Http\Controllers\Api\AI\ConversationController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\CoordinatorEvaluationController;
use App\Http\Controllers\Api\DashboardController;
use App\Http\Controllers\Api\EvaluationAssignmentController;
use App\Http\Controllers\Api\EvaluationRubricController;
use App\Http\Controllers\Api\ProjectActivationController;
use App\Http\Controllers\Api\ProjectController;
use App\Http\Controllers\Api\ProjectEvidenceController;
use App\Http\Controllers\Api\ProjectMembershipController;
use App\Http\Controllers\Api\ProjectPlanningController;
use App\Http\Controllers\Api\ProposalController;
use App\Http\Controllers\Api\ProposalDocumentController;
use App\Http\Controllers\Api\ProposalRevisionController;
use Illuminate\Support\Facades\Route;

Route::post('/login', [AuthController::class, 'login']);

Route::middleware([
    'auth:sanctum',
    'session.version',
])->group(function () {
    Route::post('/logout', [AuthController::class, 'logout']);

    Route::get('/me', [AuthController::class, 'me']);
    Route::get('/dashboard', DashboardController::class);

    Route::prefix('assistant')->group(function () {
        Route::get('/status', [AssistantController::class, 'status']);
        Route::get('/conversations', [ConversationController::class, 'index']);
        Route::post('/conversations', [ConversationController::class, 'store'])
            ->middleware('throttle:assistant');
        Route::get('/conversations/{conversation}', [ConversationController::class, 'show']);
        Route::delete('/conversations/{conversation}', [ConversationController::class, 'destroy']);
        Route::post('/chat', [AssistantController::class, 'chat'])
            ->middleware([
                'throttle:assistant',
                'throttle:assistant-global',
                'assistant.concurrent',
            ]);
    });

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

    Route::middleware('role:coordinator')->group(function () {
        Route::get(
            '/proposals/{proposal}/activation-readiness',
            [ProjectActivationController::class, 'readiness']
        );
        Route::post(
            '/proposals/{proposal}/activate',
            [ProjectActivationController::class, 'activate']
        );
    });

    Route::get('/projects', [ProjectController::class, 'index']);
    Route::get('/projects/{project}', [ProjectController::class, 'show']);
    Route::patch('/projects/{project}', [ProjectController::class, 'update']);

    Route::get('/projects/{project}/members', [ProjectMembershipController::class, 'index']);
    Route::get('/projects/{project}/memberships/history', [ProjectMembershipController::class, 'history']);
    Route::post('/projects/{project}/members', [ProjectMembershipController::class, 'store']);
    Route::delete(
        '/projects/{project}/members/{membership}',
        [ProjectMembershipController::class, 'deactivate']
    );
    Route::post(
        '/projects/{project}/members/{membership}/reactivate',
        [ProjectMembershipController::class, 'reactivate']
    );

    Route::get('/projects/{project}/milestones', [ProjectPlanningController::class, 'milestones']);
    Route::post('/projects/{project}/milestones', [ProjectPlanningController::class, 'createMilestone']);
    Route::patch(
        '/projects/{project}/milestones/{milestone}',
        [ProjectPlanningController::class, 'updateMilestone']
    );
    Route::get('/projects/{project}/tasks', [ProjectPlanningController::class, 'tasks']);
    Route::post('/projects/{project}/tasks', [ProjectPlanningController::class, 'createTask']);
    Route::patch(
        '/projects/{project}/tasks/{task}',
        [ProjectPlanningController::class, 'updateTask']
    );
    Route::patch(
        '/projects/{project}/tasks/{task}/status',
        [ProjectPlanningController::class, 'updateTaskStatus']
    );
    Route::get(
        '/projects/{project}/tasks/{task}/history',
        [ProjectPlanningController::class, 'taskHistory']
    );

    Route::get('/projects/{project}/evidences', [ProjectEvidenceController::class, 'index']);
    Route::post(
        '/projects/{project}/tasks/{task}/evidences',
        [ProjectEvidenceController::class, 'store']
    );
    Route::get('/evidences/{evidence}/download', [ProjectEvidenceController::class, 'download']);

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
    Route::get(
        '/proposals/{proposal}/revisions/{revision}/documents',
        [ProposalDocumentController::class, 'index']
    );
    Route::post(
        '/proposals/{proposal}/revisions/{revision}/documents',
        [ProposalDocumentController::class, 'store']
    );
    Route::get(
        '/proposals/{proposal}/revisions/{revision}/documents/{document}/download',
        [ProposalDocumentController::class, 'download']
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
