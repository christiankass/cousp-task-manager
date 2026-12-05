<?php

namespace App\Services;

use App\Models\User;
use App\Services\Settings\InstitutionSettings;

/**
 * Choix de chaque personne : quels types de notification recevoir, et par quel canal
 * (dans l'application, par e-mail, sur le téléphone). Sans choix enregistré, tout est reçu.
 */
class NotificationPreferences
{
    public const CHANNELS = ['in_app', 'email', 'push'];

    /**
     * Canaux qu'on ne peut pas couper, par type : une tâche critique reste toujours
     * visible dans l'application.
     */
    public const LOCKED = [
        'task_critical' => ['in_app'],
    ];

    public function wants(User $user, string $type, string $channel): bool
    {
        if (in_array($channel, self::LOCKED[$type] ?? [], true)) {
            return true;
        }

        return (bool) ($user->notification_preferences[$type][$channel] ?? true);
    }

    /**
     * @param  array<string, array<string, bool>>  $changes
     */
    public function update(User $user, array $changes): void
    {
        $current = $user->notification_preferences ?? [];
        foreach ($changes as $type => $channels) {
            foreach ($channels as $channel => $enabled) {
                if (in_array($channel, self::LOCKED[$type] ?? [], true)) {
                    continue;
                }
                $current[$type][$channel] = (bool) $enabled;
            }
        }
        $user->forceFill(['notification_preferences' => $current])->save();
    }

    /** Vue complète pour l'écran « Mes notifications ». */
    public function describe(User $user): array
    {
        $available = [
            'in_app' => true,
            'email' => (bool) app(InstitutionSettings::class)->get('mail_notifications'),
            'push' => (bool) config('cousp.push_notifications'),
        ];

        return [
            'channels' => array_map(fn (string $c) => [
                'key' => $c,
                'label' => __("notifications.preferences.channels.{$c}"),
                'available' => $available[$c],
            ], self::CHANNELS),
            'types' => array_map(fn (string $type) => [
                'type' => $type,
                'label' => $this->label($type),
                'description' => $this->description($type),
                'locked' => self::LOCKED[$type] ?? [],
                'channels' => array_combine(self::CHANNELS, array_map(fn ($c) => $this->wants($user, $type, $c), self::CHANNELS)),
            ], Notifier::TYPES),
        ];
    }

    private function label(string $type): string
    {
        $key = "notifications.preferences.types.{$type}.label";
        $label = __($key);

        // Type ajouté sans libellé : on retombe sur le titre de la notification, sans la référence.
        return $label !== $key ? $label : trim(strtok(__("notifications.{$type}.title", ['reference' => '']), ':'));
    }

    private function description(string $type): ?string
    {
        $key = "notifications.preferences.types.{$type}.description";
        $description = __($key);

        return $description !== $key ? $description : null;
    }
}
