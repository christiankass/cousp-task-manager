<?php

namespace Tests\Feature\Administration;

use Tests\Feature\Tasks\TaskTestCase;

class AuditTest extends TaskTestCase
{
    public function test_only_audit_viewers_can_read_the_journal(): void
    {
        $this->getJson('/api/v1/audit/logs', $this->loginAs($this->agent, $this->cousp))->assertForbidden();
        $this->getJson('/api/v1/audit/summary', $this->loginAs($this->head, $this->cousp))->assertForbidden();

        $admin = $this->member($this->cousp, 'institution_admin');
        $this->getJson('/api/v1/audit/logs', $this->loginAs($admin, $this->cousp))->assertOk();
    }

    public function test_journal_lists_actions_with_readable_labels_and_filters(): void
    {
        $this->createTask();
        $admin = $this->member($this->cousp, 'institution_admin', attributes: ['name' => 'Admin COUSP']);
        $headers = $this->loginAs($admin, $this->cousp);

        $logs = $this->getJson('/api/v1/audit/logs?module=task', $headers)->assertOk();
        $logs->assertJsonPath('data.0.action', 'task.created')
            ->assertJsonPath('data.0.action_label', 'Tâche créée')
            ->assertJsonPath('data.0.entity_type', 'task')
            ->assertJsonPath('data.0.user.name', 'Chef');
        $this->assertStringContainsString('Préparer le rapport', $logs->json('data.0.entity_label'));

        $this->getJson('/api/v1/audit/logs?user_id='.$this->head->id.'&module=auth', $headers)
            ->assertJsonPath('data.0.action', 'auth.login');

        $this->assertContains('task', collect($this->getJson('/api/v1/audit/modules', $headers)->json('data'))->pluck('module')->all());

        $this->get('/api/v1/audit/logs?format=xlsx', $headers)->assertOk()->assertDownload();
        $this->getJson('/api/v1/audit/logs?module=audit', $headers)->assertJsonPath('data.0.action', 'audit.exported');
    }

    public function test_validation_decisions_are_audited(): void
    {
        $id = $this->createTask();
        $this->postJson("/api/v1/tasks/{$id}/submit", [], $this->loginAs($this->agent, $this->cousp))->assertOk();
        $this->postJson("/api/v1/tasks/{$id}/reject", ['comments' => 'Il manque les chiffres'], $this->loginAs($this->head, $this->cousp))->assertOk();

        $admin = $this->member($this->cousp, 'institution_admin');
        $actions = collect($this->getJson('/api/v1/audit/logs?module=task', $this->loginAs($admin, $this->cousp))->json('data'))->pluck('action');
        $this->assertContains('task.submitted', $actions);
        $this->assertContains('task.rejected', $actions);
    }

    public function test_logins_and_summary_cover_failed_attempts_of_members_only(): void
    {
        $this->postJson('/api/v1/auth/login', ['email' => $this->agent->email, 'password' => 'mauvais-mot-de-passe'])->assertStatus(401);
        $outsider = $this->member($this->institution('INSP'), 'agent');
        $this->postJson('/api/v1/auth/login', ['email' => $outsider->email, 'password' => 'mauvais-mot-de-passe'])->assertStatus(401);

        $admin = $this->member($this->cousp, 'institution_admin');
        $headers = $this->loginAs($admin, $this->cousp);

        $failed = $this->getJson('/api/v1/audit/logins?status=failed', $headers)->assertOk();
        $failed->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.email', $this->agent->email)
            ->assertJsonPath('data.0.failure_reason', 'bad_credentials');

        $summary = $this->getJson('/api/v1/audit/summary?days=7', $headers)->assertOk();
        $summary->assertJsonPath('data.logins.failed', 1)
            ->assertJsonPath('data.failed_by_account.0.email', $this->agent->email)
            ->assertJsonPath('data.mfa.privileged', 1)
            ->assertJsonPath('data.mfa.protected', 0);
    }
}
