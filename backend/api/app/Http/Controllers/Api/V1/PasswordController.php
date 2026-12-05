<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Notifications\ResetPasswordEmail;
use App\Services\AuditLogger;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Str;
use Illuminate\Validation\Rules\Password as PasswordRule;
use Illuminate\Validation\ValidationException;

/**
 * Mot de passe oublié et activation d'un compte invité (routes publiques).
 * Les deux finissent de la même façon : la personne choisit son mot de passe,
 * toutes ses anciennes sessions sont fermées et elle se reconnecte.
 */
class PasswordController extends Controller
{
    public function __construct(private AuditLogger $audit) {}

    public function forgot(Request $request): JsonResponse
    {
        $data = $request->validate(['email' => ['required', 'email', 'max:190']]);
        $email = Str::lower($data['email']);

        // Un compte désactivé ne reçoit rien ; la réponse reste la même pour ne pas
        // révéler quelles adresses existent.
        $user = User::query()->where('email', $email)->first();
        if ($user && $user->isActive()) {
            Password::broker('users')->sendResetLink(['email' => $email], function (User $user, string $token) {
                $user->notify((new ResetPasswordEmail($token))->locale($user->preferred_language ?: 'fr'));
            });
        }

        return ApiResponse::success(null, __('auth.reset_link_sent'));
    }

    public function reset(Request $request): JsonResponse
    {
        return $this->complete($request, 'users', 'auth.password_reset', __('auth.password_reset_done'));
    }

    public function acceptInvitation(Request $request): JsonResponse
    {
        return $this->complete($request, 'invitations', 'auth.invitation_accepted', __('auth.invitation_accepted'));
    }

    private function complete(Request $request, string $broker, string $auditAction, string $message): JsonResponse
    {
        $data = $request->validate([
            'email' => ['required', 'email', 'max:190'],
            'token' => ['required', 'string', 'max:200'],
            'password' => ['required', 'confirmed', PasswordRule::defaults()],
        ]);
        $data['email'] = Str::lower($data['email']);

        $status = Password::broker($broker)->reset($data, function (User $user, string $password) use ($auditAction) {
            $user->forceFill([
                'password' => $password,
                'invited_at' => null,
                'email_verified_at' => $user->email_verified_at ?? now(),
            ])->save();

            // Toutes les sessions ouvertes (web, téléphone) sont fermées.
            $user->tokens()->delete();
            $this->audit->log($auditAction, $user, actor: $user);
        });

        if ($status !== Password::PASSWORD_RESET) {
            throw ValidationException::withMessages([
                'token' => [__($broker === 'invitations' ? 'auth.invitation_invalid' : 'auth.reset_invalid')],
            ]);
        }

        return ApiResponse::success(null, $message);
    }
}
