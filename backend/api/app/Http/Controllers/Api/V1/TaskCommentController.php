<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\InstitutionUserMembership;
use App\Models\TaskComment;
use App\Models\User;
use App\Services\Notifier;
use App\Services\Tasks\TaskAccess;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;

class TaskCommentController extends Controller
{
    public function __construct(private Notifier $notifier, private TaskAccess $access) {}

    public function index(Request $request, string $id): JsonResponse
    {
        $task = TaskController::findVisible($request, $id);
        $comments = $task->comments()->with('user')->get();
        $names = User::query()->whereIn('id', $comments->pluck('mentions')->flatten()->filter()->unique()->values())->pluck('name', 'id');

        return ApiResponse::success($comments->map(fn ($c) => $this->present($c, $names)));
    }

    /**
     * Toute personne qui voit la tâche peut la commenter ; les intervenants sont notifiés.
     * Les personnes mentionnées avec « @ » (champ mentions) reçoivent une notification dédiée.
     */
    public function store(Request $request, string $id): JsonResponse
    {
        $task = TaskController::findVisible($request, $id);
        $data = $request->validate([
            'content' => ['required', 'string', 'max:10000'],
            'mentions' => ['sometimes', 'array', 'max:20'],
            'mentions.*' => ['uuid'],
        ]);

        // On ne retient que les personnes qui peuvent voir la tâche.
        $mentioned = $this->candidates()->whereIn('users.id', array_unique($data['mentions'] ?? []))->get()
            ->filter(fn (User $u) => $this->access->canView($u, $task))
            ->values();

        $comment = TaskComment::query()->create([
            'task_id' => $task->id,
            'user_id' => $request->user()->id,
            'content' => $data['content'],
            'mentions' => $mentioned->isEmpty() ? null : $mentioned->pluck('id')->all(),
        ]);

        $this->notifier->task('task_mentioned', $task, $mentioned, $request->user());
        $this->notifier->task('task_commented', $task, $task->assignments()->pluck('user_id')->push($task->created_by)
            ->diff($mentioned->pluck('id')), $request->user());

        return ApiResponse::success($this->present($comment->load('user'), $mentioned->pluck('name', 'id')), __('messages.created'), 201);
    }

    /** Personnes que l'on peut mentionner : membres actifs de l'institution qui voient la tâche. */
    public function mentionable(Request $request, string $id): JsonResponse
    {
        $task = TaskController::findVisible($request, $id);
        $search = trim($request->string('search')->toString());

        $users = $this->candidates()
            ->where('users.id', '!=', $request->user()->id)
            ->when($search !== '', fn ($q) => $q->where('name', 'ilike', '%'.addcslashes($search, '%_\\').'%'))
            ->orderBy('name')
            ->limit(50)
            ->get()
            ->filter(fn (User $u) => $this->access->canView($u, $task))
            ->take(10)
            ->map(fn (User $u) => ['id' => $u->id, 'name' => $u->name])
            ->values();

        return ApiResponse::success($users);
    }

    private function candidates()
    {
        return User::query()
            ->whereIn('users.id', InstitutionUserMembership::query()->select('user_id'))
            ->where('status', 'active');
    }

    /** @param  Collection<string, string>  $names */
    private function present(TaskComment $c, Collection $names): array
    {
        return [
            'id' => $c->id,
            'content' => $c->content,
            'author' => ['id' => $c->user->id, 'name' => $c->user->name],
            'mentions' => collect($c->mentions ?? [])->filter(fn ($id) => $names->has($id))
                ->map(fn ($id) => ['id' => $id, 'name' => $names[$id]])->values(),
            'created_at' => $c->created_at?->toIso8601ZuluString(),
        ];
    }
}
