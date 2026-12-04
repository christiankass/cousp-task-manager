<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\TaskType;
use App\Http\Controllers\Controller;
use App\Models\OrganizationUnit;
use App\Models\TaskAttachment;
use App\Services\Tasks\TaskAccess;
use App\Support\ApiResponse;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/**
 * Espace documentaire (Module 6, menu « Documents ») : toutes les pièces jointes et
 * livrables des tâches que l'utilisateur peut consulter, en un seul endroit.
 *
 * Le dépôt se fait dans la fiche de la tâche ; le téléchargement passe par
 * GET /tasks/{id}/attachments/{attachmentId}, qui contrôle l'accès et trace l'action.
 */
class DocumentController extends Controller
{
    /** Familles de fichiers, par extension. */
    public const CATEGORIES = [
        'pdf' => ['pdf'],
        'word' => ['doc', 'docx', 'txt'],
        'excel' => ['xls', 'xlsx', 'csv'],
        'presentation' => ['ppt', 'pptx'],
        'image' => ['jpg', 'jpeg', 'png'],
        'archive' => ['zip'],
    ];

    public function __construct(private TaskAccess $access) {}

    public function index(Request $request): JsonResponse
    {
        $data = $request->validate([
            'q' => ['nullable', 'string', 'max:100'],
            'category' => ['nullable', Rule::in([...array_keys(self::CATEGORIES), 'other'])],
            'organization_unit_id' => ['nullable', 'uuid'],
            'uploaded_by' => ['nullable', 'uuid'],
            'task_type' => ['nullable', Rule::enum(TaskType::class)],
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date', 'after_or_equal:from'],
            'mine' => ['nullable', 'boolean'],
            'per_page' => ['nullable', 'integer', 'min:5', 'max:100'],
        ]);

        $query = $this->filtered($request, $data);
        $stats = (clone $query)->toBase()->cloneWithout(['columns', 'orders'])->selectRaw('count(*) as total, coalesce(sum(task_attachments.file_size), 0) as size')->first();

        $page = $query->with(['uploader', 'task.organizationUnit'])
            ->latest('task_attachments.created_at')
            ->paginate($data['per_page'] ?? 25);

        return ApiResponse::success(
            $page->setCollection($page->getCollection()->map(fn ($a) => $this->present($a))),
            meta: ['summary' => ['total' => (int) $stats->total, 'total_size' => (int) $stats->size]],
        );
    }

    private function filtered(Request $request, array $data): Builder
    {
        $user = $request->user();
        $visible = $this->access->visibleQuery($user)->select('tasks.id');

        $query = TaskAttachment::query()->select('task_attachments.*')->whereIn('task_attachments.task_id', $visible);

        if (! empty($data['q'])) {
            $term = '%'.mb_strtolower(trim($data['q'])).'%';
            $query->where(function (Builder $q) use ($term) {
                $q->whereRaw('lower(task_attachments.file_name) like ?', [$term])
                    ->orWhereHas('task', fn (Builder $t) => $t->whereRaw('lower(tasks.reference) like ?', [$term])->orWhereRaw('lower(tasks.title) like ?', [$term]));
            });
        }

        if (! empty($data['category'])) {
            $this->whereCategory($query, $data['category']);
        }

        if (! empty($data['organization_unit_id'])) {
            $unit = OrganizationUnit::query()->find($data['organization_unit_id']);
            $ids = $unit ? $unit->descendantIds() : [];
            $query->whereHas('task', fn (Builder $t) => $t->whereIn('tasks.organization_unit_id', $ids));
        }

        if (! empty($data['task_type'])) {
            $query->whereHas('task', fn (Builder $t) => $t->where('tasks.task_type', $data['task_type']));
        }

        if (! empty($data['mine'])) {
            $query->where('task_attachments.uploaded_by', $user->id);
        } elseif (! empty($data['uploaded_by'])) {
            $query->where('task_attachments.uploaded_by', $data['uploaded_by']);
        }

        if (! empty($data['from'])) {
            $query->where('task_attachments.created_at', '>=', $data['from']);
        }
        if (! empty($data['to'])) {
            $query->where('task_attachments.created_at', '<', date('Y-m-d', strtotime($data['to'].' +1 day')));
        }

        return $query;
    }

    private function whereCategory(Builder $query, string $category): void
    {
        $extensions = $category === 'other' ? array_merge(...array_values(self::CATEGORIES)) : self::CATEGORIES[$category];
        $pattern = '\.('.implode('|', $extensions).')$';

        $category === 'other'
            ? $query->whereRaw('lower(task_attachments.file_name) !~ ?', [$pattern])
            : $query->whereRaw('lower(task_attachments.file_name) ~ ?', [$pattern]);
    }

    public static function categoryOf(string $fileName): string
    {
        $ext = strtolower(pathinfo($fileName, PATHINFO_EXTENSION));
        foreach (self::CATEGORIES as $category => $extensions) {
            if (in_array($ext, $extensions, true)) {
                return $category;
            }
        }

        return 'other';
    }

    private function present(TaskAttachment $a): array
    {
        $task = $a->task;

        return [
            'id' => $a->id,
            'file_name' => $a->file_name,
            'category' => self::categoryOf($a->file_name),
            'mime_type' => $a->mime_type,
            'file_size' => $a->file_size,
            'checksum' => $a->checksum,
            'uploaded_by' => $a->uploader ? ['id' => $a->uploader->id, 'name' => $a->uploader->name] : null,
            'created_at' => $a->created_at?->toIso8601ZuluString(),
            'task' => [
                'id' => $task->id,
                'reference' => $task->reference,
                'title' => $task->title,
                'task_type' => $task->task_type?->value,
                'status' => $task->status?->value,
                'organization_unit' => $task->organizationUnit ? ['id' => $task->organizationUnit->id, 'name' => $task->organizationUnit->name] : null,
            ],
        ];
    }
}
