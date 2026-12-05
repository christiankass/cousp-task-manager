<?php

namespace App\Services;

use App\Jobs\SendPushNotification;
use App\Models\AppNotification;
use App\Models\DeviceToken;
use App\Models\Task;
use App\Models\User;
use App\Notifications\TaskEmail;
use App\Services\Settings\InstitutionSettings;
use App\Support\Tenancy\TenantContext;
use Illuminate\Support\Collection;

/**
 * Notifications du §4.7 : enregistrées dans l'application et envoyées par e-mail
 * (en file d'attente), dans la langue de chaque destinataire, selon les choix de chacun
 * (voir NotificationPreferences).
 */
class Notifier
{
    public const TYPES = [
        'task_assigned', 'task_updated', 'task_due_soon', 'task_overdue', 'task_submitted',
        'task_rejected', 'task_validated', 'task_commented', 'task_mentioned', 'task_critical',
    ];

    public function __construct(private TenantContext $context, private NotificationPreferences $preferences) {}

    /**
     * @param  iterable<User|string>  $recipients  utilisateurs ou identifiants
     */
    public function task(string $type, Task $task, iterable $recipients, ?User $actor = null, array $params = []): void
    {
        $users = $this->resolve($recipients)->reject(fn (User $u) => $actor && $u->id === $actor->id);

        foreach ($users as $user) {
            $locale = $user->preferred_language ?: 'fr';
            $replace = $params + [
                'reference' => $task->reference,
                'title' => $task->title,
                'actor' => $actor?->name ?? __('notifications.system', [], $locale),
                'due' => $task->due_at?->timezone($this->context->institution()?->timezone ?? 'UTC')->format('d/m/Y H:i') ?? '-',
            ];

            $title = __("notifications.{$type}.title", $replace, $locale);
            $message = __("notifications.{$type}.message", $replace, $locale);

            // Chaque personne choisit ce qu'elle reçoit, et par quel canal.
            $notification = null;
            if ($this->preferences->wants($user, $type, 'in_app')) {
                $notification = AppNotification::query()->create([
                    'user_id' => $user->id,
                    'notification_type' => $type,
                    'title' => $title,
                    'message' => $message,
                    'related_entity_type' => 'task',
                    'related_entity_id' => $task->id,
                    'data' => ['reference' => $task->reference],
                ]);
            }

            if (config('cousp.push_notifications') && $this->preferences->wants($user, $type, 'push')) {
                $tokens = DeviceToken::query()->where('user_id', $user->id)->pluck('token')->all();
                if ($tokens !== []) {
                    SendPushNotification::dispatch($this->context->id(), $tokens, $title, $message, [
                        'type' => $type, 'task_id' => $task->id, 'notification_id' => $notification?->id,
                    ]);
                }
            }

            if (app(InstitutionSettings::class)->get('mail_notifications') && $this->preferences->wants($user, $type, 'email')) {
                $user->notify((new TaskEmail($title, $message, $task->id))->locale($locale));
            }
        }
    }

    /** @return Collection<int, User> */
    private function resolve(iterable $recipients): Collection
    {
        $ids = collect($recipients)
            ->map(fn ($r) => $r instanceof User ? $r->id : $r)
            ->filter()
            ->unique()
            ->values();

        return $ids->isEmpty() ? collect() : User::query()->whereIn('id', $ids)->where('status', 'active')->get();
    }
}
