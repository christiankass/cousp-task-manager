<?php

namespace App\Console\Commands;

use App\Models\Institution;
use App\Models\TaskAttachment;
use App\Services\AuditLogger;
use App\Services\Security\VirusScanner;
use App\Services\Tasks\TaskHistory;
use App\Support\Tenancy\TenantContext;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Storage;

/**
 * Analyse les documents acceptés pendant une panne de l'antivirus (statut « pending »),
 * et avec --all ceux déposés avant sa mise en service (« skipped »).
 * Un document infecté est supprimé ; la suppression est tracée dans la tâche et dans l'audit.
 */
class ScanPendingAttachments extends Command
{
    protected $signature = 'attachments:scan-pending {--all : analyser aussi les documents déposés avant la mise en service de l\'antivirus}';

    protected $description = 'Analyse avec l\'antivirus les documents qui ne l\'ont pas encore été';

    public function handle(TenantContext $context, VirusScanner $scanner, TaskHistory $history, AuditLogger $audit): int
    {
        if (! config('cousp.antivirus.enabled')) {
            $this->info('Analyse antivirus désactivée (ANTIVIRUS_ENABLED=false).');

            return self::SUCCESS;
        }
        if (! $scanner->ping()) {
            $this->warn('L\'antivirus ne répond pas : nouvel essai au prochain passage.');

            return self::SUCCESS;
        }

        $statuses = $this->option('all') ? [TaskAttachment::SCAN_PENDING, TaskAttachment::SCAN_SKIPPED] : [TaskAttachment::SCAN_PENDING];
        $counts = ['clean' => 0, 'infected' => 0, 'failed' => 0];
        $disk = Storage::disk(config('cousp.attachments.disk'));

        $institutions = $context->withoutIsolation(fn () => Institution::query()->get());
        foreach ($institutions as $institution) {
            $context->runAs($institution, function () use ($statuses, $scanner, $history, $audit, $disk, &$counts) {
                TaskAttachment::query()->whereIn('scan_status', $statuses)->with('task')->chunkById(100, function ($attachments) use ($scanner, $history, $audit, $disk, &$counts) {
                    foreach ($attachments as $attachment) {
                        $stream = $disk->readStream($attachment->storage_path);
                        if (! $stream) {
                            $counts['failed']++;

                            continue;
                        }
                        try {
                            $result = $scanner->scanStream($stream);
                        } finally {
                            fclose($stream);
                        }

                        if ($result->isClean()) {
                            $attachment->forceFill(['scan_status' => TaskAttachment::SCAN_CLEAN, 'scanned_at' => now()])->save();
                            $counts['clean']++;
                        } elseif ($result->isInfected()) {
                            $disk->delete($attachment->storage_path);
                            $attachment->delete();
                            $details = ['file_name' => $attachment->file_name, 'virus' => $result->detail];
                            $history->record($attachment->task, 'attachment_removed_virus', null, null, null, null, $details);
                            $audit->log('task.attachment_virus_detected', $attachment->task, [], $details + ['stage' => 'rescan', 'uploaded_by' => $attachment->uploaded_by]);
                            $this->warn("Virus {$result->detail} : « {$attachment->file_name} » supprimé (tâche {$attachment->task->reference}).");
                            $counts['infected']++;
                        } else {
                            $counts['failed']++;
                        }
                    }
                });
            });
        }

        $this->info("Documents sains : {$counts['clean']}, infectés et supprimés : {$counts['infected']}, non analysés : {$counts['failed']}.");

        return self::SUCCESS;
    }
}
