<?php

namespace Tests\Feature\Auth;

use App\Models\User;
use App\Notifications\InvitationEmail;
use App\Notifications\ResetPasswordEmail;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

class PasswordResetAndInvitationTest extends TestCase
{
    private const NEW_PASSWORD = 'Nouveau@Pass456';

    public function test_forgot_password_sends_a_link_that_sets_a_new_password(): void
    {
        Notification::fake();
        $cousp = $this->institution('COUSP');
        $agent = $this->member($cousp, 'agent');
        $headers = $this->loginAs($agent, $cousp);

        $this->postJson('/api/v1/auth/forgot-password', ['email' => strtoupper($agent->email)])->assertOk();

        $token = null;
        Notification::assertSentTo($agent, ResetPasswordEmail::class, function (ResetPasswordEmail $n) use (&$token, $agent) {
            $token = $n->token;

            return str_contains($n->toMail($agent)->actionUrl, '/reinitialiser-mot-de-passe?token=');
        });

        $this->postJson('/api/v1/auth/reset-password', [
            'email' => $agent->email, 'token' => 'wrong', 'password' => self::NEW_PASSWORD, 'password_confirmation' => self::NEW_PASSWORD,
        ])->assertUnprocessable()->assertJsonValidationErrors('token');

        $this->postJson('/api/v1/auth/reset-password', [
            'email' => $agent->email, 'token' => $token, 'password' => self::NEW_PASSWORD, 'password_confirmation' => self::NEW_PASSWORD,
        ])->assertOk();

        // Les anciennes sessions sont fermées, le nouveau mot de passe fonctionne, l'ancien non.
        $this->getJson('/api/v1/auth/me', $headers)->assertUnauthorized();
        $this->postJson('/api/v1/auth/login', ['email' => $agent->email, 'password' => self::PASSWORD])->assertUnauthorized();
        $this->postJson('/api/v1/auth/login', ['email' => $agent->email, 'password' => self::NEW_PASSWORD])->assertOk();

        // Un lien ne sert qu'une fois.
        $this->postJson('/api/v1/auth/reset-password', [
            'email' => $agent->email, 'token' => $token, 'password' => self::NEW_PASSWORD, 'password_confirmation' => self::NEW_PASSWORD,
        ])->assertUnprocessable();
    }

    public function test_forgot_password_does_not_reveal_unknown_or_disabled_accounts(): void
    {
        Notification::fake();
        $cousp = $this->institution('COUSP');
        $disabled = $this->member($cousp, 'agent', attributes: ['status' => 'inactive']);

        $unknown = $this->postJson('/api/v1/auth/forgot-password', ['email' => 'personne@test.local'])->assertOk();
        $known = $this->postJson('/api/v1/auth/forgot-password', ['email' => $disabled->email])->assertOk();

        $this->assertSame($unknown->json('message'), $known->json('message'));
        Notification::assertNothingSent();
    }

    public function test_a_new_user_receives_an_invitation_and_activates_the_account(): void
    {
        Notification::fake();
        $cousp = $this->institution('COUSP');
        $admin = $this->member($cousp, 'institution_admin');

        $created = $this->postJson('/api/v1/users', [
            'name' => 'Nouvel Agent', 'email' => 'nouvel.agent@test.local', 'role_code' => 'agent',
        ], $this->loginAs($admin, $cousp))
            ->assertCreated()
            ->assertJsonPath('data.invitation_pending', true);

        $user = User::query()->findOrFail($created->json('data.id'));
        $token = null;
        Notification::assertSentTo($user, InvitationEmail::class, function (InvitationEmail $n) use (&$token, $user) {
            $token = $n->token;

            return $n->institutionName === 'Institution COUSP'
                && str_contains($n->toMail($user)->actionUrl, '/activer-compte?token=');
        });
        $this->assertNotNull($token);

        // Un lien de « mot de passe oublié » ne permet pas d'activer et inversement.
        $this->postJson('/api/v1/auth/reset-password', [
            'email' => $user->email, 'token' => $token, 'password' => self::NEW_PASSWORD, 'password_confirmation' => self::NEW_PASSWORD,
        ])->assertUnprocessable();

        $this->postJson('/api/v1/auth/accept-invitation', [
            'email' => $user->email, 'token' => $token, 'password' => self::NEW_PASSWORD, 'password_confirmation' => self::NEW_PASSWORD,
        ])->assertOk();

        $this->assertFalse($user->refresh()->hasPendingInvitation());
        $this->assertNotNull($user->email_verified_at);
        $this->postJson('/api/v1/auth/login', ['email' => $user->email, 'password' => self::NEW_PASSWORD])->assertOk();
    }

    public function test_an_existing_account_added_to_another_institution_gets_a_plain_welcome(): void
    {
        Notification::fake();
        $cousp = $this->institution('COUSP');
        $insp = $this->institution('INSP');
        $existing = $this->member($cousp, 'agent');
        $admin = $this->member($insp, 'institution_admin');

        $this->postJson('/api/v1/users', ['name' => 'X', 'email' => $existing->email], $this->loginAs($admin, $insp))
            ->assertCreated()
            ->assertJsonPath('data.invitation_pending', false);

        Notification::assertSentTo($existing, InvitationEmail::class, fn (InvitationEmail $n) => $n->token === null);
        // Son mot de passe n'a pas changé.
        $this->postJson('/api/v1/auth/login', ['email' => $existing->email, 'password' => self::PASSWORD, 'institution_code' => 'INSP'])->assertOk();
    }

    public function test_invitation_can_be_resent_only_while_pending(): void
    {
        Notification::fake();
        $cousp = $this->institution('COUSP');
        $admin = $this->member($cousp, 'institution_admin');
        $headers = $this->loginAs($admin, $cousp);
        $id = $this->postJson('/api/v1/users', ['name' => 'A', 'email' => 'a@test.local'], $headers)->json('data.id');
        $active = $this->member($cousp, 'agent');

        $this->postJson("/api/v1/users/{$id}/invitation", [], $headers)->assertOk();
        Notification::assertSentToTimes(User::query()->find($id), InvitationEmail::class, 2);

        $this->postJson("/api/v1/users/{$active->id}/invitation", [], $headers)->assertUnprocessable();
    }
}
