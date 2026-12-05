<?php

namespace Tests\Feature;

use App\Notifications\TaskEmail;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Notification;
use Tests\Feature\Tasks\TaskTestCase;

class NotificationPreferenceTest extends TaskTestCase
{
    public function test_everything_is_received_by_default(): void
    {
        $response = $this->getJson('/api/v1/notification-preferences', $this->loginAs($this->agent, $this->cousp))->assertOk();

        $response->assertJsonPath('data.channels.0.key', 'in_app')
            ->assertJsonPath('data.types.0.type', 'task_assigned')
            ->assertJsonPath('data.types.0.label', 'Nouvelle tâche confiée')
            ->assertJsonPath('data.types.0.channels', ['in_app' => true, 'email' => true, 'push' => true]);
    }

    public function test_a_person_can_turn_off_a_channel_for_a_type(): void
    {
        Http::fake(['exp.host/*' => Http::response(['data' => [['status' => 'ok']]])]);
        $agent = $this->loginAs($this->agent, $this->cousp);
        $this->postJson('/api/v1/devices', ['token' => 'ExponentPushToken[abc123]', 'platform' => 'android'], $agent)->assertCreated();

        $this->putJson('/api/v1/notification-preferences', [
            'preferences' => ['task_assigned' => ['email' => false, 'push' => false]],
        ], $agent)->assertOk()->assertJsonPath('data.types.0.channels', ['in_app' => true, 'email' => false, 'push' => false]);

        $this->createTask();

        // Toujours visible dans l'application, mais ni e-mail ni téléphone.
        $this->assertContains('task_assigned', $this->notificationsOf($this->agent));
        Notification::assertNotSentTo($this->agent, TaskEmail::class);
        Http::assertNothingSent();
    }

    public function test_turning_off_in_app_keeps_the_other_channels(): void
    {
        $agent = $this->loginAs($this->agent, $this->cousp);
        $this->putJson('/api/v1/notification-preferences', ['preferences' => ['task_assigned' => ['in_app' => false]]], $agent)->assertOk();

        $this->createTask();

        $this->assertNotContains('task_assigned', $this->notificationsOf($this->agent));
        Notification::assertSentTo($this->agent, TaskEmail::class);
    }

    public function test_critical_tasks_always_appear_in_the_app(): void
    {
        $agent = $this->loginAs($this->agent, $this->cousp);
        $types = $this->putJson('/api/v1/notification-preferences', ['preferences' => ['task_critical' => ['in_app' => false, 'email' => false]]], $agent)
            ->assertOk()
            ->json('data.types');

        // Recherche par type : la position dans la liste change quand un type est ajouté.
        $critical = collect($types)->firstWhere('type', 'task_critical');
        $this->assertSame(['in_app'], $critical['locked']);
        $this->assertTrue($critical['channels']['in_app']);
        $this->assertFalse($critical['channels']['email']);
    }

    public function test_preferences_are_personal(): void
    {
        $this->putJson('/api/v1/notification-preferences', ['preferences' => ['task_assigned' => ['in_app' => false]]], $this->loginAs($this->otherAgent, $this->cousp))->assertOk();

        $this->createTask();

        $this->assertContains('task_assigned', $this->notificationsOf($this->agent));
    }

    public function test_unknown_types_and_channels_are_refused(): void
    {
        $agent = $this->loginAs($this->agent, $this->cousp);
        $this->putJson('/api/v1/notification-preferences', ['preferences' => ['pizza' => ['email' => false]]], $agent)->assertUnprocessable();
        $this->putJson('/api/v1/notification-preferences', ['preferences' => ['task_assigned' => ['sms' => false]]], $agent)->assertUnprocessable();
        $this->putJson('/api/v1/notification-preferences', ['preferences' => ['task_assigned' => ['email' => 'peut-être']]], $agent)->assertUnprocessable();

        $this->assertNull($this->agent->refresh()->notification_preferences);
    }

    public function test_labels_follow_the_language(): void
    {
        $this->agent->forceFill(['preferred_language' => 'en'])->save();

        $this->getJson('/api/v1/notification-preferences', $this->loginAs($this->agent, $this->cousp))
            ->assertOk()
            ->assertJsonPath('data.channels.1.label', 'By email');
    }
}
