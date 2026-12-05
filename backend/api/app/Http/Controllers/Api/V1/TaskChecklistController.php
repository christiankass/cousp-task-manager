<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Task;
use App\Models\TaskChecklist;
use App\Models\TaskChecklistItem;
use App\Services\Tasks\TaskAccess;
use App\Services\Tasks\TaskHistory;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpKernel\Exception\ConflictHttpException;

/**
 * Listes de contrôle d'une tâche (C5, C6).
 *
 * Les intervenants (gestionnaire de la tâche, responsable, collaborateurs) créent les
 * listes et cochent les éléments. Seul le gestionnaire rend une liste obligatoire ou
 * supprime une liste obligatoire : une liste obligatoire doit être entièrement cochée
 * avant la soumission pour validation.
 */
class TaskChecklistController extends Controller
{
    public function __construct(private TaskAccess $access, private TaskHistory $history) {}

    public function index(Request $request, string $id): JsonResponse
    {
        $task = TaskController::findVisible($request, $id);

        return ApiResponse::success($this->all($task));
    }

    public function store(Request $request, string $id): JsonResponse
    {
        $task = $this->editable($request, $id);
        $data = $request->validate([
            'title' => ['required', 'string', 'max:255'],
            'is_required' => ['sometimes', 'boolean'],
            'items' => ['sometimes', 'array', 'max:100'],
            'items.*' => ['required', 'string', 'max:500'],
        ]);

        if (($data['is_required'] ?? false) && ! $this->access->canManage($request->user(), $task)) {
            abort(403, __('tasks.checklist_required_manager_only'));
        }

        DB::transaction(function () use ($task, $data, $request) {
            $checklist = TaskChecklist::query()->create([
                'task_id' => $task->id,
                'title' => $data['title'],
                'is_required' => $data['is_required'] ?? false,
                'position' => (int) $task->checklists()->max('position') + 1,
                'created_by' => $request->user()->id,
            ]);

            foreach (array_values($data['items'] ?? []) as $i => $title) {
                TaskChecklistItem::query()->create(['checklist_id' => $checklist->id, 'title' => $title, 'position' => $i + 1]);
            }
        });

        return ApiResponse::success($this->all($task), __('messages.created'), 201);
    }

    public function update(Request $request, string $id, string $checklistId): JsonResponse
    {
        $task = $this->editable($request, $id);
        $checklist = $task->checklists()->findOrFail($checklistId);
        $data = $request->validate([
            'title' => ['sometimes', 'string', 'max:255'],
            'is_required' => ['sometimes', 'boolean'],
        ]);

        if (array_key_exists('is_required', $data) && $data['is_required'] !== $checklist->is_required
            && ! $this->access->canManage($request->user(), $task)) {
            abort(403, __('tasks.checklist_required_manager_only'));
        }

        $checklist->update($data);

        return ApiResponse::success($this->all($task), __('messages.updated'));
    }

    public function destroy(Request $request, string $id, string $checklistId): JsonResponse
    {
        $task = $this->editable($request, $id);
        $checklist = $task->checklists()->findOrFail($checklistId);

        if ($checklist->is_required && ! $this->access->canManage($request->user(), $task)) {
            abort(403, __('tasks.checklist_required_manager_only'));
        }

        $checklist->delete();

        return ApiResponse::success($this->all($task), __('messages.deleted'));
    }

    public function addItem(Request $request, string $id, string $checklistId): JsonResponse
    {
        $task = $this->editable($request, $id);
        $checklist = $task->checklists()->findOrFail($checklistId);
        $data = $request->validate(['title' => ['required', 'string', 'max:500']]);

        TaskChecklistItem::query()->create([
            'checklist_id' => $checklist->id,
            'title' => $data['title'],
            'position' => (int) $checklist->items()->max('position') + 1,
        ]);

        return ApiResponse::success($this->all($task), __('messages.created'), 201);
    }

    /** Cocher / décocher ou renommer un élément. */
    public function updateItem(Request $request, string $id, string $itemId): JsonResponse
    {
        $task = $this->editable($request, $id);
        $item = $this->item($task, $itemId);
        $data = $request->validate([
            'title' => ['sometimes', 'string', 'max:500'],
            'is_completed' => ['sometimes', 'boolean'],
        ]);

        DB::transaction(function () use ($task, $item, $data, $request) {
            if (array_key_exists('title', $data)) {
                $item->title = $data['title'];
            }

            if (array_key_exists('is_completed', $data) && $data['is_completed'] !== $item->is_completed) {
                $item->is_completed = $data['is_completed'];
                $item->completed_by = $data['is_completed'] ? $request->user()->id : null;
                $item->completed_at = $data['is_completed'] ? now() : null;
                $this->history->record($task, $data['is_completed'] ? 'checklist_item_checked' : 'checklist_item_unchecked',
                    null, null, $request->user(), null, ['item' => $item->title, 'checklist' => $item->checklist->title]);
            }

            $item->save();
        });

        return ApiResponse::success($this->all($task), __('messages.updated'));
    }

    public function destroyItem(Request $request, string $id, string $itemId): JsonResponse
    {
        $task = $this->editable($request, $id);
        $item = $this->item($task, $itemId);

        if ($item->checklist->is_required && ! $this->access->canManage($request->user(), $task)) {
            abort(403, __('tasks.checklist_required_manager_only'));
        }

        $item->delete();

        return ApiResponse::success($this->all($task), __('messages.deleted'));
    }

    /** Tâche visible, ouverte, et sur laquelle l'utilisateur intervient. */
    private function editable(Request $request, string $id): Task
    {
        $task = TaskController::findVisible($request, $id);
        $user = $request->user();
        abort_unless($this->access->canManage($user, $task) || $this->access->canExecute($user, $task), 403, __('messages.forbidden'));

        if ($task->status->isClosed()) {
            throw new ConflictHttpException(__('tasks.task_closed'));
        }

        return $task;
    }

    private function item(Task $task, string $itemId): TaskChecklistItem
    {
        return TaskChecklistItem::query()
            ->whereIn('checklist_id', $task->checklists()->select('id'))
            ->with('checklist')
            ->findOrFail($itemId);
    }

    private function all(Task $task): array
    {
        return $task->checklists()->with('items.completer')->get()->map(fn (TaskChecklist $c) => [
            'id' => $c->id,
            'title' => $c->title,
            'is_required' => $c->is_required,
            'total' => $c->items->count(),
            'completed' => $c->items->where('is_completed', true)->count(),
            'items' => $c->items->map(fn (TaskChecklistItem $i) => [
                'id' => $i->id,
                'title' => $i->title,
                'is_completed' => $i->is_completed,
                'completed_by' => $i->completer ? ['id' => $i->completer->id, 'name' => $i->completer->name] : null,
                'completed_at' => $i->completed_at?->toIso8601ZuluString(),
            ])->values(),
        ])->values()->all();
    }
}
