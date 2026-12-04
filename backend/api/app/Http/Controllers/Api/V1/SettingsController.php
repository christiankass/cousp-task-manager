<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Institution;
use App\Models\InstitutionSetting;
use App\Services\AuditLogger;
use App\Services\Settings\InstitutionSettings;
use App\Support\ApiResponse;
use App\Support\Tenancy\TenantContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/**
 * Paramètres de l'institution active (§5 « L'administrateur peut gérer les paramètres
 * institutionnels », API §18 /institutions/{id}/settings). Réservé à settings.manage.
 */
class SettingsController extends Controller
{
    private const INSTITUTION_FIELDS = ['name', 'description', 'timezone', 'default_language'];

    public function __construct(private TenantContext $context, private InstitutionSettings $settings, private AuditLogger $audit) {}

    public function show(): JsonResponse
    {
        return ApiResponse::success($this->present());
    }

    public function update(Request $request): JsonResponse
    {
        $limits = InstitutionSettings::limits();
        $data = $request->validate([
            'institution' => ['sometimes', 'array'],
            'institution.name' => ['sometimes', 'string', 'min:2', 'max:190'],
            'institution.description' => ['sometimes', 'nullable', 'string', 'max:2000'],
            'institution.timezone' => ['sometimes', 'timezone:all'],
            'institution.default_language' => ['sometimes', Rule::in(['fr', 'en'])],
            'settings' => ['sometimes', 'array'],
            'settings.mail_notifications' => ['sometimes', 'boolean'],
            'settings.due_soon_hours' => ['sometimes', 'integer', 'min:1', 'max:'.$limits['due_soon_hours_max']],
            'settings.mfa_enforce_privileged' => ['sometimes', 'boolean'],
            'settings.attachments_max_mb' => ['sometimes', 'integer', 'min:1', 'max:'.$limits['attachments_max_mb']],
        ]);

        $institution = $this->institution();
        $instFields = array_intersect_key($data['institution'] ?? [], array_flip(self::INSTITUTION_FIELDS));
        $newSettings = array_intersect_key($data['settings'] ?? [], InstitutionSettings::defaults());

        $oldInst = $institution->only(array_keys($instFields));
        $oldSettings = $this->settings->all();

        DB::transaction(function () use ($institution, $instFields, $newSettings, $request) {
            if ($instFields !== []) {
                $this->context->withoutIsolation(fn () => $institution->update($instFields));
            }

            if ($newSettings !== []) {
                $row = InstitutionSetting::query()->firstOrNew(['institution_id' => $institution->id]);
                $row->values = array_merge((array) $row->values, $newSettings);
                $row->updated_by = $request->user()->id;
                $row->save();
            }
        });

        $this->settings->forget();
        $this->context->institution()?->refresh();

        // Seules les valeurs réellement modifiées sont inscrites au journal d'audit.
        $old = [];
        $new = [];
        foreach ($instFields as $key => $value) {
            if (($oldInst[$key] ?? null) !== $value) {
                [$old[$key], $new[$key]] = [$oldInst[$key] ?? null, $value];
            }
        }
        foreach ($this->settings->all() as $key => $value) {
            if ($oldSettings[$key] !== $value) {
                [$old[$key], $new[$key]] = [$oldSettings[$key], $value];
            }
        }

        if ($new !== []) {
            $this->audit->log('settings.updated', $institution, $old, $new);
        }

        return ApiResponse::success($this->present(), __('messages.updated'));
    }

    private function institution(): Institution
    {
        return $this->context->withoutIsolation(fn () => Institution::query()->findOrFail($this->context->id()));
    }

    private function present(): array
    {
        $institution = $this->institution();
        $row = InstitutionSetting::query()->with('editor')->first();

        return [
            'institution' => [
                'id' => $institution->id,
                'name' => $institution->name,
                'code' => $institution->code,
                'description' => $institution->description,
                'timezone' => $institution->timezone,
                'default_language' => $institution->default_language,
            ],
            'settings' => $this->settings->all(),
            'limits' => InstitutionSettings::limits(),
            'updated_at' => $row?->updated_at?->toIso8601ZuluString(),
            'updated_by' => $row?->editor ? ['id' => $row->editor->id, 'name' => $row->editor->name] : null,
        ];
    }
}
