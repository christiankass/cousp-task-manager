<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Task;
use App\Models\TaskAttachment;
use App\Services\AuditLogger;
use App\Services\Security\ScanResult;
use App\Services\Security\VirusScanner;
use App\Services\Settings\InstitutionSettings;
use App\Services\Tasks\TaskHistory;
use App\Support\ApiResponse;
use App\Support\Tenancy\TenantContext;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Pièces jointes et livrables. Les fichiers sont stockés hors du dossier public,
 * sous un nom aléatoire, et ne sont servis qu'après contrôle d'accès à la tâche.
 * Chaque fichier est analysé par l'antivirus (ClamAV) avant d'être enregistré.
 */
class TaskAttachmentController extends Controller
{
    public function __construct(private TenantContext $context, private TaskHistory $history, private AuditLogger $audit, private VirusScanner $scanner) {}

    public function index(Request $request, string $id): JsonResponse
    {
        $task = TaskController::findVisible($request, $id);

        return ApiResponse::success($task->attachments()->with('uploader')->latest()->get()->map(fn ($a) => $this->present($a)));
    }

    public function store(Request $request, string $id): JsonResponse
    {
        $task = TaskController::findVisible($request, $id);
        $user = $request->user();
        abort_unless($task->isAssignee($user) || $task->created_by === $user->id, 403, __('messages.forbidden'));

        $request->validate([
            'file' => ['required', 'file', 'max:'.(app(InstitutionSettings::class)->get('attachments_max_mb') * 1024), 'mimes:'.implode(',', config('cousp.attachments.mimes'))],
        ]);

        $file = $request->file('file');
        $fileName = Str::limit(basename($file->getClientOriginalName()), 250, '');
        $scanStatus = $this->scan($file->getRealPath(), $fileName, $task);

        $disk = config('cousp.attachments.disk');
        $path = $file->storeAs(
            'attachments/'.$this->context->id().'/'.$task->id,
            Str::uuid().'.'.$file->extension(),
            $disk
        );

        $attachment = TaskAttachment::query()->create([
            'task_id' => $task->id,
            'uploaded_by' => $user->id,
            'file_name' => $fileName,
            'mime_type' => $file->getMimeType(),
            'file_size' => $file->getSize(),
            'storage_path' => $path,
            'checksum' => hash_file('sha256', $file->getRealPath()),
            'scan_status' => $scanStatus,
            'scanned_at' => $scanStatus === TaskAttachment::SCAN_CLEAN ? now() : null,
        ]);

        $this->history->record($task, 'attachment_added', null, null, $user, null, ['file_name' => $attachment->file_name]);

        return ApiResponse::success($this->present($attachment->load('uploader')), __('messages.created'), 201);
    }

    /**
     * Analyse le fichier avant tout enregistrement et renvoie son statut d'analyse.
     * Virus : dépôt refusé et tracé. Antivirus muet : refus si ANTIVIRUS_REQUIRED, sinon
     * accepté « en attente » et analysé plus tard par attachments:scan-pending.
     */
    private function scan(string $path, string $fileName, Task $task): string
    {
        if (! config('cousp.antivirus.enabled')) {
            return TaskAttachment::SCAN_SKIPPED;
        }

        $result = $this->scanner->scanFile($path);

        if ($result->isInfected()) {
            $this->audit->log('task.attachment_virus_detected', $task, [], ['file_name' => $fileName, 'virus' => $result->detail, 'stage' => 'upload']);

            $message = __('messages.file_infected', ['virus' => $result->detail]);

            throw new HttpResponseException(ApiResponse::error($message, 'FILE_INFECTED', 422));
        }

        if ($result->status === ScanResult::UNAVAILABLE) {
            $required = (bool) config('cousp.antivirus.required');
            $this->audit->log('task.attachment_scan_unavailable', $task, [], ['file_name' => $fileName, 'reason' => $result->detail, 'accepted' => ! $required]);

            if ($required) {
                throw new HttpResponseException(ApiResponse::error(__('messages.antivirus_unavailable'), 'ANTIVIRUS_UNAVAILABLE', 503));
            }

            return TaskAttachment::SCAN_PENDING;
        }

        return TaskAttachment::SCAN_CLEAN;
    }

    public function download(Request $request, string $id, string $attachmentId): StreamedResponse
    {
        $task = TaskController::findVisible($request, $id);
        $attachment = TaskAttachment::query()->where('task_id', $task->id)->findOrFail($attachmentId);
        $this->audit->log('task.attachment_downloaded', $attachment);

        return Storage::disk(config('cousp.attachments.disk'))->download($attachment->storage_path, $attachment->file_name, [
            'Content-Type' => $attachment->mime_type,
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    private function present(TaskAttachment $a): array
    {
        return [
            'id' => $a->id,
            'file_name' => $a->file_name,
            'mime_type' => $a->mime_type,
            'file_size' => $a->file_size,
            'checksum' => $a->checksum,
            'scan_status' => $a->scan_status,
            'uploaded_by' => ['id' => $a->uploader->id, 'name' => $a->uploader->name],
            'created_at' => $a->created_at?->toIso8601ZuluString(),
        ];
    }
}
