<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Services\NotificationPreferences;
use App\Services\Notifier;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Préférences de notification (§26) : chacun règle les siennes. */
class NotificationPreferenceController extends Controller
{
    public function __construct(private NotificationPreferences $preferences) {}

    public function show(Request $request): JsonResponse
    {
        return ApiResponse::success($this->preferences->describe($request->user()));
    }

    /**
     * Corps attendu : { "preferences": { "task_assigned": { "email": false, "push": true } } }.
     * Seuls les types et canaux envoyés sont modifiés.
     */
    public function update(Request $request): JsonResponse
    {
        $data = $request->validate([
            'preferences' => ['required', 'array:'.implode(',', Notifier::TYPES)],
            'preferences.*' => ['array:'.implode(',', NotificationPreferences::CHANNELS)],
            'preferences.*.*' => ['boolean'],
        ]);

        $user = $request->user();
        $this->preferences->update($user, $data['preferences']);

        return ApiResponse::success($this->preferences->describe($user->refresh()), __('messages.updated'));
    }
}
