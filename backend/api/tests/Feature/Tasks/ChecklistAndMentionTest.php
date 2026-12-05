<?php

namespace Tests\Feature\Tasks;

use App\Models\TaskStatusHistory;

class ChecklistAndMentionTest extends TaskTestCase
{
    public function test_assignee_ticks_checklist_and_required_list_blocks_submission(): void
    {
        $id = $this->createTask();
        $head = $this->loginAs($this->head, $this->cousp);

        $lists = $this->postJson("/api/v1/tasks/{$id}/checklists", [
            'title' => 'Avant envoi', 'is_required' => true, 'items' => ['Collecter les données', 'Relire le rapport'],
        ], $head)->assertCreated()
            ->assertJsonPath('data.0.title', 'Avant envoi')
            ->assertJsonPath('data.0.is_required', true)
            ->assertJsonPath('data.0.total', 2)
            ->assertJsonPath('data.0.completed', 0)
            ->json('data');

        $agent = $this->loginAs($this->agent, $this->cousp);
        $this->getJson("/api/v1/tasks/{$id}", $agent)->assertJsonPath('data.can.checklist', true)->assertJsonPath('data.can.checklist_manage', false);

        // La soumission est bloquée tant que la liste obligatoire n'est pas cochée.
        $this->postJson("/api/v1/tasks/{$id}/submit", [], $agent)->assertStatus(409);

        // L'exécutant ne peut pas retirer l'obligation ni supprimer la liste.
        $this->putJson("/api/v1/tasks/{$id}/checklists/{$lists[0]['id']}", ['is_required' => false], $agent)->assertForbidden();
        $this->deleteJson("/api/v1/tasks/{$id}/checklists/{$lists[0]['id']}", [], $agent)->assertForbidden();

        foreach ($lists[0]['items'] as $item) {
            $this->patchJson("/api/v1/tasks/{$id}/checklist-items/{$item['id']}", ['is_completed' => true], $agent)->assertOk();
        }

        $this->getJson("/api/v1/tasks/{$id}/checklists", $agent)
            ->assertJsonPath('data.0.completed', 2)
            ->assertJsonPath('data.0.items.0.completed_by.name', 'Agent');
        $this->assertSame(2, TaskStatusHistory::query()->where('task_id', $id)->where('event', 'checklist_item_checked')->count());

        $this->postJson("/api/v1/tasks/{$id}/submit", [], $agent)->assertOk()->assertJsonPath('data.status', 'submitted');
    }

    public function test_assignee_can_add_own_optional_list_and_outsiders_cannot(): void
    {
        $id = $this->createTask();
        $agent = $this->loginAs($this->agent, $this->cousp);

        $list = $this->postJson("/api/v1/tasks/{$id}/checklists", ['title' => 'Mes étapes'], $agent)->assertCreated()->json('data.0');
        $this->postJson("/api/v1/tasks/{$id}/checklists", ['title' => 'Imposée', 'is_required' => true], $agent)->assertForbidden();
        $this->postJson("/api/v1/tasks/{$id}/checklists/{$list['id']}/items", ['title' => 'Appeler la province'], $agent)
            ->assertCreated()->assertJsonPath('data.0.items.0.title', 'Appeler la province');

        // Une liste facultative non cochée ne bloque pas la soumission.
        $this->postJson("/api/v1/tasks/{$id}/submit", [], $agent)->assertOk();

        // L'autre agent ne voit pas la tâche.
        $this->getJson("/api/v1/tasks/{$id}/checklists", $this->loginAs($this->otherAgent, $this->cousp))->assertNotFound();
    }

    public function test_mention_notifies_the_person_and_only_people_who_see_the_task(): void
    {
        $id = $this->createTask();
        $agent = $this->loginAs($this->agent, $this->cousp);

        // Le directeur voit les tâches de sa direction, l'autre agent non.
        $names = collect($this->getJson("/api/v1/tasks/{$id}/mentionable", $agent)->assertOk()->json('data'))->pluck('name');
        $this->assertContains('Directeur', $names);
        $this->assertContains('Chef', $names);
        $this->assertNotContains('Autre agent', $names);
        $this->assertNotContains('Agent', $names);
        $this->getJson("/api/v1/tasks/{$id}/mentionable?search=dir", $agent)->assertJsonCount(1, 'data');

        $this->postJson("/api/v1/tasks/{$id}/comments", [
            'content' => '@Directeur pouvez-vous confirmer ? @Autre agent pour info',
            'mentions' => [$this->director->id, $this->otherAgent->id],
        ], $agent)->assertCreated()
            ->assertJsonCount(1, 'data.mentions')
            ->assertJsonPath('data.mentions.0.name', 'Directeur');

        $this->assertContains('task_mentioned', $this->notificationsOf($this->director));
        $this->assertNotContains('task_mentioned', $this->notificationsOf($this->otherAgent));
        $this->assertContains('task_commented', $this->notificationsOf($this->head));
        $this->assertNotContains('task_mentioned', $this->notificationsOf($this->head));

        $this->getJson("/api/v1/tasks/{$id}/comments", $agent)->assertJsonPath('data.0.mentions.0.name', 'Directeur');
    }
}
