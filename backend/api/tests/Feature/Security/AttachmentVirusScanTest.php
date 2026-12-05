<?php

namespace Tests\Feature\Security;

use App\Models\AuditLog;
use App\Models\TaskAttachment;
use App\Services\Security\VirusScanner;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\Feature\Tasks\TaskTestCase;

class AttachmentVirusScanTest extends TaskTestCase
{
    private FakeVirusScanner $scanner;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('local');
        config(['cousp.antivirus.enabled' => true, 'cousp.antivirus.required' => true]);
        $this->scanner = new FakeVirusScanner;
        $this->app->instance(VirusScanner::class, $this->scanner);
    }

    private function upload(string $taskId, string $content, string $name = 'rapport.pdf')
    {
        return $this->post(
            "/api/v1/tasks/{$taskId}/attachments",
            ['file' => UploadedFile::fake()->createWithContent($name, $content)],
            $this->loginAs($this->agent, $this->cousp) + ['Accept' => 'application/json'],
        );
    }

    public function test_clean_file_is_saved_and_marked_as_scanned(): void
    {
        $task = $this->createTask();

        $this->upload($task, 'contenu sain')->assertCreated()->assertJsonPath('data.scan_status', 'clean');

        $attachment = TaskAttachment::query()->sole();
        $this->assertSame('clean', $attachment->scan_status);
        $this->assertNotNull($attachment->scanned_at);
        Storage::disk('local')->assertExists($attachment->storage_path);
    }

    public function test_infected_file_is_rejected_with_a_clear_message_and_audited(): void
    {
        $task = $this->createTask();

        $this->upload($task, 'contenu VIRUS', 'facture.docx')
            ->assertStatus(422)
            ->assertJsonPath('code', 'FILE_INFECTED')
            ->assertJsonPath('message', __('messages.file_infected', ['virus' => 'Test.Virus']));

        $this->assertSame(0, TaskAttachment::query()->count());
        $this->assertEmpty(Storage::disk('local')->allFiles());

        $log = AuditLog::query()->where('action', 'task.attachment_virus_detected')->sole();
        $this->assertSame($task, $log->entity_id);
        $this->assertSame($this->agent->id, $log->user_id);
        $this->assertSame(['file_name' => 'facture.docx', 'virus' => 'Test.Virus', 'stage' => 'upload'], $log->new_values);
    }

    public function test_upload_is_refused_when_antivirus_is_down_and_required(): void
    {
        $task = $this->createTask();
        $this->scanner->down = true;

        $this->upload($task, 'contenu sain')
            ->assertStatus(503)
            ->assertJsonPath('code', 'ANTIVIRUS_UNAVAILABLE')
            ->assertJsonPath('message', __('messages.antivirus_unavailable'));

        $this->assertSame(0, TaskAttachment::query()->count());
        $this->assertSame(['file_name' => 'rapport.pdf', 'reason' => 'Antivirus injoignable', 'accepted' => false], AuditLog::query()->where('action', 'task.attachment_scan_unavailable')->sole()->new_values);
    }

    public function test_file_accepted_while_antivirus_down_is_scanned_later_and_removed_if_infected(): void
    {
        config(['cousp.antivirus.required' => false]);
        $task = $this->createTask();
        $this->scanner->down = true;

        $this->upload($task, 'contenu sain', 'sain.pdf')->assertCreated()->assertJsonPath('data.scan_status', 'pending');
        $this->upload($task, 'contenu VIRUS', 'piege.xlsx')->assertCreated()->assertJsonPath('data.scan_status', 'pending');

        // Toujours en panne : rien ne change.
        $this->artisan('attachments:scan-pending')->assertSuccessful();
        $this->assertSame(2, TaskAttachment::query()->where('scan_status', 'pending')->count());

        // L'antivirus revient : le fichier sain est validé, le fichier infecté supprimé.
        $this->scanner->down = false;
        $this->artisan('attachments:scan-pending')->assertSuccessful();

        $this->assertSame(['sain.pdf'], TaskAttachment::query()->pluck('file_name')->all());
        $this->assertSame('clean', TaskAttachment::query()->sole()->scan_status);
        $this->assertCount(1, Storage::disk('local')->allFiles());

        $this->getJson("/api/v1/tasks/{$task}/history", $this->loginAs($this->agent, $this->cousp))
            ->assertOk()
            ->assertJsonFragment(['event' => 'attachment_removed_virus']);
        $this->assertSame('rescan', AuditLog::query()->where('action', 'task.attachment_virus_detected')->sole()->new_values['stage']);
    }

    public function test_scan_all_checks_files_uploaded_before_the_antivirus(): void
    {
        config(['cousp.antivirus.enabled' => false]);
        $task = $this->createTask();
        $this->upload($task, 'ancien VIRUS')->assertCreated()->assertJsonPath('data.scan_status', 'skipped');
        $this->assertSame(0, $this->scanner->scans);

        config(['cousp.antivirus.enabled' => true]);
        $this->artisan('attachments:scan-pending')->assertSuccessful();
        $this->assertSame(1, TaskAttachment::query()->count());

        $this->artisan('attachments:scan-pending --all')->assertSuccessful();
        $this->assertSame(0, TaskAttachment::query()->count());
    }

    public function test_status_command_reports_whether_antivirus_works(): void
    {
        $this->artisan('antivirus:status')->assertSuccessful();

        $this->scanner->down = true;
        $this->artisan('antivirus:status')->assertFailed();
    }
}
