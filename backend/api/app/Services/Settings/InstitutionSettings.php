<?php

namespace App\Services\Settings;

use App\Models\InstitutionSetting;
use App\Support\Tenancy\TenantContext;

/**
 * Lecture des paramètres de l'institution active.
 *
 * Les réglages du serveur (fichier .env) servent de valeurs par défaut et de garde-fous :
 * - l'envoi d'e-mails n'est possible que si le serveur l'autorise ;
 * - la double authentification imposée par le serveur ne peut pas être levée par une institution ;
 * - la taille des pièces jointes ne peut pas dépasser la limite du serveur.
 */
class InstitutionSettings
{
    /** @var array<string, array<string, mixed>> */
    private array $cache = [];

    public function __construct(private TenantContext $context) {}

    /** Valeurs par défaut, issues de la configuration du serveur. */
    public static function defaults(): array
    {
        return [
            'mail_notifications' => (bool) config('cousp.mail_notifications'),
            'due_soon_hours' => (int) config('cousp.due_soon_hours'),
            'mfa_enforce_privileged' => (bool) config('cousp.mfa_enforce_privileged'),
            'attachments_max_mb' => self::serverMaxMb(),
        ];
    }

    /** Limites imposées par le serveur, affichées dans l'écran des paramètres. */
    public static function limits(): array
    {
        return [
            'mail_available' => (bool) config('cousp.mail_notifications'),
            'mfa_forced_by_server' => (bool) config('cousp.mfa_enforce_privileged'),
            'attachments_max_mb' => self::serverMaxMb(),
            'due_soon_hours_max' => 168,
        ];
    }

    public static function serverMaxMb(): int
    {
        return max(1, (int) floor(((int) config('cousp.attachments.max_kb')) / 1024));
    }

    /** Valeurs enregistrées pour l'institution (sans valeurs par défaut). */
    public function stored(?string $institutionId = null): array
    {
        $institutionId ??= $this->context->id();
        if ($institutionId === null) {
            return [];
        }

        return $this->cache[$institutionId] ??= (array) ($this->context->withoutIsolation(
            fn () => InstitutionSetting::query()->where('institution_id', $institutionId)->value('values')
        ) ?? []);
    }

    /** Valeurs effectives : enregistrées, sinon par défaut, puis bornées par le serveur. */
    public function all(?string $institutionId = null): array
    {
        $values = array_intersect_key($this->stored($institutionId), self::defaults()) + self::defaults();
        $limits = self::limits();

        $values['mail_notifications'] = $limits['mail_available'] && (bool) $values['mail_notifications'];
        $values['mfa_enforce_privileged'] = $limits['mfa_forced_by_server'] || (bool) $values['mfa_enforce_privileged'];
        $values['attachments_max_mb'] = min(max(1, (int) $values['attachments_max_mb']), $limits['attachments_max_mb']);
        $values['due_soon_hours'] = min(max(1, (int) $values['due_soon_hours']), $limits['due_soon_hours_max']);

        return $values;
    }

    public function get(string $key, ?string $institutionId = null): mixed
    {
        return $this->all($institutionId)[$key] ?? null;
    }

    public function forget(?string $institutionId = null): void
    {
        unset($this->cache[$institutionId ?? $this->context->id() ?? '']);
    }
}
