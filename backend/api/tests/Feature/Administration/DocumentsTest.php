<?php

namespace Tests\Feature\Administration;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\Feature\Tasks\TaskTestCase;

class DocumentsTest extends TaskTestCase
{
    private function upload(string $taskId, string $name, array $headers): void
    {
        $this->post("/api/v1/tasks/{$taskId}/attachments", ['file' => UploadedFile::fake()->create($name, 50)], $headers + ['Accept' => 'application/json'])->assertCreated();
    }

    public function test_documents_list_only_shows_files_of_visible_tasks(): void
    {
        Storage::fake('local');
        $agent = $this->loginAs($this->agent, $this->cousp);

        $mine = $this->createTask();
        $this->upload($mine, 'rapport-hebdo.pdf', $agent);
        $this->upload($mine, 'tableau.xlsx', $agent);

        $other = $this->createTask(['title' => 'Tâche de l\'autre agent', 'assignees' => [['user_id' => $this->otherAgent->id, 'role' => 'responsible']]]);
        $this->upload($other, 'confidentiel.docx', $this->loginAs($this->otherAgent, $this->cousp));

        // L'agent ne voit que les documents de ses tâches.
        $this->getJson('/api/v1/documents', $agent)
            ->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('meta.summary.total', 2)
            ->assertJsonPath('meta.pagination.total', 2);

        // Le chef de service voit toute son unité.
        $head = $this->loginAs($this->head, $this->cousp);
        $this->getJson('/api/v1/documents', $head)->assertOk()->assertJsonCount(3, 'data');

        // Filtres : famille de fichiers, recherche, déposés par moi.
        $this->getJson('/api/v1/documents?category=pdf', $head)->assertJsonCount(1, 'data')->assertJsonPath('data.0.file_name', 'rapport-hebdo.pdf')->assertJsonPath('data.0.category', 'pdf');
        $this->getJson('/api/v1/documents?category=excel', $head)->assertJsonCount(1, 'data');
        $this->getJson('/api/v1/documents?q=autre agent', $head)->assertJsonCount(1, 'data')->assertJsonPath('data.0.file_name', 'confidentiel.docx');
        $this->getJson('/api/v1/documents?mine=1', $agent)->assertJsonCount(2, 'data');
        $this->getJson('/api/v1/documents?mine=1', $head)->assertJsonCount(0, 'data');
        $this->getJson('/api/v1/documents?organization_unit_id='.$this->direction->id, $head)->assertJsonCount(3, 'data');
    }

    public function test_documents_are_isolated_between_institutions(): void
    {
        Storage::fake('local');
        $id = $this->createTask();
        $this->upload($id, 'rapport.pdf', $this->loginAs($this->agent, $this->cousp));

        $other = $this->institution('INSP');
        $admin = $this->member($other, 'institution_admin');
        $this->getJson('/api/v1/documents', $this->loginAs($admin, $other))->assertOk()->assertJsonCount(0, 'data');
    }
}
