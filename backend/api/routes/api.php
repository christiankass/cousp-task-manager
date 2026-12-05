<?php

use App\Http\Controllers\Api\V1\ApprovalTemplateController;
use App\Http\Controllers\Api\V1\AuditController;
use App\Http\Controllers\Api\V1\AuthController;
use App\Http\Controllers\Api\V1\DashboardController;
use App\Http\Controllers\Api\V1\DeviceController;
use App\Http\Controllers\Api\V1\DocumentController;
use App\Http\Controllers\Api\V1\HealthEventController;
use App\Http\Controllers\Api\V1\InstitutionController;
use App\Http\Controllers\Api\V1\MeetingController;
use App\Http\Controllers\Api\V1\MissionController;
use App\Http\Controllers\Api\V1\NotificationController;
use App\Http\Controllers\Api\V1\NotificationPreferenceController;
use App\Http\Controllers\Api\V1\OrganizationUnitController;
use App\Http\Controllers\Api\V1\PasswordController;
use App\Http\Controllers\Api\V1\RecommendationController;
use App\Http\Controllers\Api\V1\ReportController;
use App\Http\Controllers\Api\V1\SettingsController;
use App\Http\Controllers\Api\V1\TaskAttachmentController;
use App\Http\Controllers\Api\V1\TaskChecklistController;
use App\Http\Controllers\Api\V1\TaskCommentController;
use App\Http\Controllers\Api\V1\TaskController;
use App\Http\Controllers\Api\V1\TaskRecurrenceController;
use App\Http\Controllers\Api\V1\TaskWorkflowController;
use App\Http\Controllers\Api\V1\TwoFactorController;
use App\Http\Controllers\Api\V1\UserController;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->group(function () {
    Route::post('auth/login', [AuthController::class, 'login'])->middleware('throttle:20,1');
    Route::post('auth/mfa/verify', [AuthController::class, 'verifyTwoFactor'])->middleware('throttle:20,1');
    Route::post('auth/forgot-password', [PasswordController::class, 'forgot'])->middleware('throttle:5,1');
    Route::post('auth/reset-password', [PasswordController::class, 'reset'])->middleware('throttle:10,1');
    Route::post('auth/accept-invitation', [PasswordController::class, 'acceptInvitation'])->middleware('throttle:10,1');

    // Routes authentifiées, sans institution active : gestion de plateforme.
    Route::middleware(['auth:sanctum', 'platform.admin'])->prefix('platform')->group(function () {
        Route::apiResource('institutions', InstitutionController::class)->except('destroy');
    });

    // Routes authentifiées dans le contexte de l'institution liée au jeton.
    Route::middleware(['auth:sanctum', 'institution', 'mfa'])->group(function () {
        Route::post('auth/logout', [AuthController::class, 'logout']);
        Route::get('auth/me', [AuthController::class, 'me']);
        Route::get('auth/institutions', [AuthController::class, 'institutions']);
        Route::put('auth/preferences', [AuthController::class, 'preferences']);
        Route::get('auth/mfa', [TwoFactorController::class, 'show']);
        Route::post('auth/mfa/setup', [TwoFactorController::class, 'setup']);
        Route::post('auth/mfa/confirm', [TwoFactorController::class, 'confirm']);
        Route::post('auth/mfa/disable', [TwoFactorController::class, 'disable']);
        Route::post('auth/change-password', [AuthController::class, 'changePassword']);

        Route::get('organization-units', [OrganizationUnitController::class, 'index'])->middleware('permission:org_units.view,org_units.manage');
        Route::get('organization-units/{organizationUnit}', [OrganizationUnitController::class, 'show'])->middleware('permission:org_units.view,org_units.manage');
        Route::get('organization-units/{organizationUnit}/members', [OrganizationUnitController::class, 'members'])->middleware('permission:org_units.view,org_units.manage');

        Route::middleware('permission:org_units.manage')->group(function () {
            Route::post('organization-units', [OrganizationUnitController::class, 'store']);
            Route::put('organization-units/{organizationUnit}', [OrganizationUnitController::class, 'update']);
            Route::delete('organization-units/{organizationUnit}', [OrganizationUnitController::class, 'destroy']);
            Route::post('organization-units/{organizationUnit}/members', [OrganizationUnitController::class, 'addMember']);
            Route::delete('organization-units/{organizationUnit}/members/{userId}', [OrganizationUnitController::class, 'removeMember'])->whereUuid('userId');
        });

        Route::get('users', [UserController::class, 'index'])->middleware('permission:users.view,users.manage');
        Route::get('users/{id}', [UserController::class, 'show'])->whereUuid('id')->middleware('permission:users.view,users.manage');

        Route::middleware('permission:users.manage')->group(function () {
            Route::post('users', [UserController::class, 'store']);
            Route::put('users/{id}', [UserController::class, 'update'])->whereUuid('id');
            Route::patch('users/{id}/status', [UserController::class, 'updateStatus'])->whereUuid('id');
            Route::post('users/{id}/invitation', [UserController::class, 'resendInvitation'])->whereUuid('id');
        });

        Route::middleware('permission:roles.assign')->group(function () {
            Route::post('users/{id}/roles', [UserController::class, 'assignRole'])->whereUuid('id');
            Route::delete('users/{id}/roles/{assignmentId}', [UserController::class, 'removeRole'])->whereUuid(['id', 'assignmentId']);
        });

        // Tâches : la visibilité fine est appliquée par TaskAccess dans chaque action.
        Route::prefix('tasks')->whereUuid(['id', 'assignmentId', 'attachmentId', 'checklistId', 'itemId'])->group(function () {
            Route::get('/', [TaskController::class, 'index']);
            Route::post('/', [TaskController::class, 'store'])->middleware('permission:tasks.create');
            Route::get('{id}', [TaskController::class, 'show']);
            Route::put('{id}', [TaskController::class, 'update']);
            Route::delete('{id}', [TaskController::class, 'destroy']);
            Route::patch('{id}/status', [TaskController::class, 'status']);
            Route::patch('{id}/progress', [TaskController::class, 'progress']);
            Route::post('{id}/assignments', [TaskController::class, 'assign']);
            Route::delete('{id}/assignments/{assignmentId}', [TaskController::class, 'unassign']);
            Route::get('{id}/history', [TaskController::class, 'history']);
            Route::get('{id}/comments', [TaskCommentController::class, 'index']);
            Route::post('{id}/comments', [TaskCommentController::class, 'store']);
            Route::get('{id}/mentionable', [TaskCommentController::class, 'mentionable']);
            Route::get('{id}/checklists', [TaskChecklistController::class, 'index']);
            Route::post('{id}/checklists', [TaskChecklistController::class, 'store']);
            Route::put('{id}/checklists/{checklistId}', [TaskChecklistController::class, 'update']);
            Route::delete('{id}/checklists/{checklistId}', [TaskChecklistController::class, 'destroy']);
            Route::post('{id}/checklists/{checklistId}/items', [TaskChecklistController::class, 'addItem']);
            Route::patch('{id}/checklist-items/{itemId}', [TaskChecklistController::class, 'updateItem']);
            Route::delete('{id}/checklist-items/{itemId}', [TaskChecklistController::class, 'destroyItem']);
            Route::get('{id}/attachments', [TaskAttachmentController::class, 'index']);
            Route::post('{id}/attachments', [TaskAttachmentController::class, 'store']);
            Route::get('{id}/attachments/{attachmentId}', [TaskAttachmentController::class, 'download']);
            Route::post('{id}/submit', [TaskWorkflowController::class, 'submit']);
            Route::get('{id}/approvals', [TaskWorkflowController::class, 'approvals']);
            Route::post('{id}/approve', [TaskWorkflowController::class, 'approve']);
            Route::post('{id}/reject', [TaskWorkflowController::class, 'reject']);
            Route::post('{id}/request-correction', [TaskWorkflowController::class, 'reject']);
        });

        Route::get('task-recurrences', [TaskRecurrenceController::class, 'index']);
        Route::post('task-recurrences', [TaskRecurrenceController::class, 'store']);
        Route::put('task-recurrences/{id}', [TaskRecurrenceController::class, 'update'])->whereUuid('id');
        Route::delete('task-recurrences/{id}', [TaskRecurrenceController::class, 'destroy'])->whereUuid('id');

        Route::get('approval-templates', [ApprovalTemplateController::class, 'index'])->middleware('permission:workflow.manage,tasks.create');
        Route::post('approval-templates', [ApprovalTemplateController::class, 'store'])->middleware('permission:workflow.manage');
        Route::put('approval-templates/{id}', [ApprovalTemplateController::class, 'update'])->whereUuid('id')->middleware('permission:workflow.manage');

        Route::prefix('health-events')->whereUuid('id')->group(function () {
            Route::get('/', [HealthEventController::class, 'index']);
            Route::post('/', [HealthEventController::class, 'store']);
            Route::get('{id}', [HealthEventController::class, 'show']);
            Route::put('{id}', [HealthEventController::class, 'update']);
            Route::post('{id}/close', [HealthEventController::class, 'close']);
            Route::post('{id}/situation-reports', [HealthEventController::class, 'addSituationReport']);
            Route::post('{id}/tasks', [HealthEventController::class, 'addTask']);
        });

        Route::prefix('meetings')->whereUuid(['id', 'participantId'])->group(function () {
            Route::get('/', [MeetingController::class, 'index']);
            Route::post('/', [MeetingController::class, 'store']);
            Route::get('{id}', [MeetingController::class, 'show']);
            Route::put('{id}', [MeetingController::class, 'update']);
            Route::post('{id}/participants', [MeetingController::class, 'addParticipants']);
            Route::patch('{id}/participants/{participantId}', [MeetingController::class, 'updateParticipant']);
            Route::delete('{id}/participants/{participantId}', [MeetingController::class, 'removeParticipant']);
            Route::post('{id}/recommendations', [MeetingController::class, 'addRecommendation']);
        });

        Route::get('recommendations', [RecommendationController::class, 'index']);
        Route::put('recommendations/{id}', [RecommendationController::class, 'update'])->whereUuid('id');
        Route::post('recommendations/{id}/convert-to-task', [RecommendationController::class, 'convert'])->whereUuid('id');

        Route::prefix('missions')->whereUuid('id')->group(function () {
            Route::get('/', [MissionController::class, 'index']);
            Route::post('/', [MissionController::class, 'store']);
            Route::get('{id}', [MissionController::class, 'show']);
            Route::post('{id}/members', [MissionController::class, 'addMember']);
            Route::post('{id}/report', [MissionController::class, 'report']);
        });

        Route::get('notifications', [NotificationController::class, 'index']);
        Route::get('notifications/unread-count', [NotificationController::class, 'unreadCount']);
        Route::post('notifications/read-all', [NotificationController::class, 'markAllRead']);
        Route::patch('notifications/{id}/read', [NotificationController::class, 'markRead'])->whereUuid('id');
        Route::get('notification-preferences', [NotificationPreferenceController::class, 'show']);
        Route::put('notification-preferences', [NotificationPreferenceController::class, 'update']);

        Route::post('devices', [DeviceController::class, 'store']);
        Route::delete('devices', [DeviceController::class, 'destroy']);

        Route::get('reports/tasks', [ReportController::class, 'tasks']);
        Route::get('reports/meetings/{id}', [ReportController::class, 'meeting'])->whereUuid('id');
        Route::get('reports/health-events/{id}', [ReportController::class, 'healthEvent'])->whereUuid('id');

        // Espace documentaire : pièces jointes des tâches visibles (téléchargement via la tâche).
        Route::get('documents', [DocumentController::class, 'index']);

        // Audit et sécurité (lecture seule).
        Route::middleware('permission:audit.view')->prefix('audit')->group(function () {
            Route::get('summary', [AuditController::class, 'summary']);
            Route::get('logs', [AuditController::class, 'logs']);
            Route::get('modules', [AuditController::class, 'modules']);
            Route::get('logins', [AuditController::class, 'logins']);
        });

        // Paramètres de l'institution active.
        Route::middleware('permission:settings.manage')->group(function () {
            Route::get('settings', [SettingsController::class, 'show']);
            Route::put('settings', [SettingsController::class, 'update']);
        });

        Route::get('dashboard/overview', [DashboardController::class, 'overview']);
        Route::get('dashboard/overdue', [DashboardController::class, 'overdue']);
    });
});
