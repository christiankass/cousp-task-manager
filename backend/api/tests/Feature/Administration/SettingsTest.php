<?php

namespace Tests\Feature\Administration;

use App\Models\AuditLog;
use App\Models\Task;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\Feature\Tasks\TaskTestCase;

class SettingsTest extends TaskTestCase
{
    public function test_only_settings_managers_can_read_or_change_settings(): void
    {
        $coordinator = $this->member($this->cousp, 'general_coordinator');
        $this->getJson('/api/v1/settings', $this->loginAs($coordinator, $this->cousp))->assertForbidden();
        $this->putJson('/api/v1/settings', ['settings' => ['due_soon_hours' => 48]], $this->loginAs($this->agent, $this->cousp))->assertForbidden();
    }

    public function test_admin_updates_institution_and_settings_and_change_is_audited(): void
    {
        config(['cousp.mail_notifications' => true, 'cousp.due_soon_hours' => 24]);
        $admin = $this->member($this->cousp, 'institution_admin');
        $headers = $this->loginAs($admin, $this->cousp);

        $this->getJson('/api/v1/settings', $headers)
            ->assertOk()
            ->assertJsonPath('data.institution.code', 'COUSP')
            ->assertJsonPath('data.settings.due_soon_hours', 24);

        $this->putJson('/api/v1/settings', [
            'institution' => ['name' => 'Centre des opérations', 'timezone' => 'Africa/Lubumbashi', 'default_language' => 'fr'],
            'settings' => ['due_soon_hours' => 48, 'mail_notifications' => false, 'attachments_max_mb' => 5],
        ], $headers)
            ->assertOk()
            ->assertJsonPath('data.institution.name', 'Centre des opérations')
            ->assertJsonPath('data.settings.due_soon_hours', 48)
            ->assertJsonPath('data.settings.mail_notifications', false)
            ->assertJsonPath('data.updated_by.id', $admin->id);

        $log = AuditLog::query()->where('action', 'settings.updated')->latest('created_at')->first();
        $this->assertEquals(['name' => 'Centre des opérations', 'timezone' => 'Africa/Lubumbashi', 'due_soon_hours' => 48, 'mail_notifications' => false, 'attachments_max_mb' => 5], $log->new_values);
        $this->assertSame(24, $log->old_values['due_soon_hours']);

        // Valeur hors des limites du serveur refusée.
        $this->putJson('/api/v1/settings', ['settings' => ['attachments_max_mb' => 10_000]], $headers)->assertUnprocessable();
    }

    public function test_settings_are_applied_to_attachments_and_due_soon_alerts(): void
    {
        Storage::fake('local');
        $admin = $this->member($this->cousp, 'institution_admin');
        $this->putJson('/api/v1/settings', ['settings' => ['attachments_max_mb' => 1, 'due_soon_hours' => 72]], $this->loginAs($admin, $this->cousp))->assertOk();

        $id = $this->createTask(['due_at' => now()->addHours(60)->toIso8601String()]);
        $agent = $this->loginAs($this->agent, $this->cousp);
        $this->post("/api/v1/tasks/{$id}/attachments", ['file' => UploadedFile::fake()->create('gros.pdf', 2048)], $agent + ['Accept' => 'application/json'])->assertUnprocessable();
        $this->post("/api/v1/tasks/{$id}/attachments", ['file' => UploadedFile::fake()->create('petit.pdf', 500)], $agent + ['Accept' => 'application/json'])->assertCreated();

        // L'échéance à 60 h entre dans la fenêtre de 72 h choisie par l'institution (24 h par défaut).
        $this->artisan('tasks:detect-deadlines')->assertSuccessful();
        $this->assertNotNull(Task::query()->find($id)->due_soon_notified_at);
    }

    public function test_institution_can_require_two_step_sign_in_for_privileged_accounts(): void
    {
        config(['cousp.mfa_enforce_privileged' => false]);
        $admin = $this->member($this->cousp, 'institution_admin');
        $headers = $this->loginAs($admin, $this->cousp);

        $this->putJson('/api/v1/settings', ['settings' => ['mfa_enforce_privileged' => true]], $headers)->assertOk();
        $this->getJson('/api/v1/users', $this->loginAs($admin, $this->cousp))->assertForbidden()->assertJsonPath('code', 'MFA_SETUP_REQUIRED');
        // Les tâches d'un agent ne sont pas concernées.
        $this->getJson('/api/v1/tasks', $this->loginAs($this->agent, $this->cousp))->assertOk();
    }
}
