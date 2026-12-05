<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\ApprovalTemplate;
use App\Models\AuditLog;
use App\Models\HealthEvent;
use App\Models\Institution;
use App\Models\InstitutionUserMembership;
use App\Models\LoginHistory;
use App\Models\Meeting;
use App\Models\OperationalMission;
use App\Models\OrganizationUnit;
use App\Models\Recommendation;
use App\Models\Task;
use App\Models\TaskAttachment;
use App\Models\TaskRecurrence;
use App\Models\User;
use App\Services\AuditLogger;
use App\Services\Reports\XlsxBuilder;
use App\Support\ApiResponse;
use App\Support\Tenancy\TenantContext;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\Response;

/**
 * Menu « Audit et sécurité » (§5, §8.4, §29.2) : journal des actions, historique des
 * connexions et synthèse de sécurité de l'institution active. Lecture seule, réservé à audit.view.
 */
class AuditController extends Controller
{
    /** Actions considérées comme sensibles (comptes, droits, paramètres, sécurité). */
    public const SENSITIVE_PREFIXES = ['user.', 'settings.', 'auth.mfa_', 'auth.password_', 'approval_template.', 'organization_unit.', 'institution.', 'task.archived', 'audit.exported'];

    /** Libellé lisible de chaque type d'élément concerné. */
    private const ENTITY_LABELS = [
        Task::class => ['task', ['reference', 'title']],
        Meeting::class => ['meeting', ['reference', 'title']],
        HealthEvent::class => ['health_event', ['reference', 'title']],
        OperationalMission::class => ['mission', ['reference']],
        Recommendation::class => ['recommendation', ['reference']],
        User::class => ['user', ['name']],
        OrganizationUnit::class => ['organization_unit', ['name']],
        Institution::class => ['institution', ['name']],
        ApprovalTemplate::class => ['approval_template', ['name']],
        TaskRecurrence::class => ['task_recurrence', ['title']],
        TaskAttachment::class => ['attachment', ['file_name']],
    ];

    private const EXPORT_LIMIT = 5000;

    public function __construct(private TenantContext $context, private AuditLogger $audit, private XlsxBuilder $xlsx) {}

    /* ---------------- Journal des actions ---------------- */

    public function logs(Request $request): JsonResponse|Response
    {
        $data = $request->validate([
            'q' => ['nullable', 'string', 'max:100'],
            'module' => ['nullable', 'string', 'max:50', 'regex:/^[a-z_]+$/'],
            'user_id' => ['nullable', 'uuid'],
            'entity_id' => ['nullable', 'uuid'],
            'sensitive' => ['nullable', 'boolean'],
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date', 'after_or_equal:from'],
            'per_page' => ['nullable', 'integer', 'min:10', 'max:100'],
            'format' => ['nullable', Rule::in(['json', 'xlsx'])],
        ]);

        $query = $this->logQuery($data)->with('user')->latest('created_at')->orderByDesc('id');

        if (($data['format'] ?? 'json') === 'xlsx') {
            return $this->exportLogs($query, $data);
        }

        $page = $query->paginate($data['per_page'] ?? 30);
        $labels = $this->entityLabels($page->getCollection());

        return ApiResponse::success($page->setCollection($page->getCollection()->map(fn ($log) => $this->presentLog($log, $labels))));
    }

    /** Liste des modules présents dans le journal, pour le filtre. */
    public function modules(): JsonResponse
    {
        $modules = AuditLog::query()
            ->selectRaw("split_part(action, '.', 1) as module, count(*) as total")
            ->groupBy('module')
            ->orderBy('module')
            ->get()
            ->map(fn ($r) => ['module' => $r->module, 'label' => self::label('modules', $r->module), 'total' => (int) $r->total]);

        return ApiResponse::success($modules);
    }

    /* ---------------- Connexions ---------------- */

    public function logins(Request $request): JsonResponse
    {
        $data = $request->validate([
            'q' => ['nullable', 'string', 'max:100'],
            'status' => ['nullable', Rule::in(['succeeded', 'failed'])],
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date', 'after_or_equal:from'],
            'per_page' => ['nullable', 'integer', 'min:10', 'max:100'],
        ]);

        $query = $this->loginQuery();
        if (! empty($data['q'])) {
            $query->whereRaw('lower(email) like ?', ['%'.mb_strtolower(trim($data['q'])).'%']);
        }
        if (! empty($data['status'])) {
            $query->where('succeeded', $data['status'] === 'succeeded');
        }
        $this->period($query, $data, 'created_at');

        $page = $query->latest('created_at')->orderByDesc('id')->paginate($data['per_page'] ?? 30);
        $names = User::query()->whereIn('id', $page->getCollection()->pluck('user_id')->filter()->unique())->pluck('name', 'id');

        return ApiResponse::success($page->setCollection($page->getCollection()->map(fn (LoginHistory $l) => [
            'id' => $l->id,
            'email' => $l->email,
            'user' => $l->user_id && isset($names[$l->user_id]) ? ['id' => $l->user_id, 'name' => $names[$l->user_id]] : null,
            'succeeded' => $l->succeeded,
            'failure_reason' => $l->failure_reason,
            'failure_reason_label' => $l->failure_reason ? self::label('failures', $l->failure_reason) : null,
            'ip_address' => $l->ip_address,
            'device' => self::device($l->user_agent),
            'created_at' => $l->created_at?->toIso8601ZuluString(),
        ])));
    }

    /* ---------------- Synthèse ---------------- */

    public function summary(Request $request): JsonResponse
    {
        $days = (int) ($request->validate(['days' => ['nullable', Rule::in([1, 7, 30, 90])]])['days'] ?? 30);
        $since = now()->subDays($days);

        $logins = $this->loginQuery()->where('created_at', '>=', $since);
        $ok = (clone $logins)->where('succeeded', true)->count();
        $failed = (clone $logins)->where('succeeded', false)->count();
        $activeUsers = (clone $logins)->where('succeeded', true)->distinct()->count('user_id');

        $failedByAccount = (clone $logins)->where('succeeded', false)
            ->selectRaw('lower(email) as email, count(*) as total, max(created_at) as last_at')
            ->groupByRaw('lower(email)')
            ->orderByDesc('total')
            ->limit(5)
            ->get()
            ->map(fn ($r) => ['email' => $r->email, 'total' => (int) $r->total, 'last_at' => Carbon::parse($r->last_at)->toIso8601ZuluString()]);

        $sensitive = $this->logQuery(['sensitive' => true])->where('created_at', '>=', $since);
        $recent = (clone $sensitive)->with('user')->latest('created_at')->limit(8)->get();
        $labels = $this->entityLabels($recent);

        return ApiResponse::success([
            'days' => $days,
            'logins' => ['succeeded' => $ok, 'failed' => $failed, 'active_users' => $activeUsers],
            'actions' => $this->logQuery([])->where('created_at', '>=', $since)->count(),
            'sensitive_actions' => (clone $sensitive)->count(),
            'failed_by_account' => $failedByAccount,
            'recent_sensitive' => $recent->map(fn ($log) => $this->presentLog($log, $labels)),
            'mfa' => $this->mfaCoverage(),
        ]);
    }

    /* ---------------- Requêtes ---------------- */

    private function logQuery(array $data): Builder
    {
        $query = AuditLog::query();

        if (! empty($data['q'])) {
            $term = '%'.mb_strtolower(trim($data['q'])).'%';
            $query->where(fn (Builder $q) => $q->whereRaw('lower(action) like ?', [$term])
                ->orWhereIn('user_id', User::query()->select('id')->whereRaw('lower(name) like ?', [$term])->orWhereRaw('lower(email) like ?', [$term])));
        }
        if (! empty($data['module'])) {
            $query->where('action', 'like', $data['module'].'.%');
        }
        if (! empty($data['user_id'])) {
            $query->where('user_id', $data['user_id']);
        }
        if (! empty($data['entity_id'])) {
            $query->where('entity_id', $data['entity_id']);
        }
        if (! empty($data['sensitive'])) {
            $query->where(function (Builder $q) {
                foreach (self::SENSITIVE_PREFIXES as $prefix) {
                    $q->orWhere('action', 'like', $prefix.'%');
                }
            });
        }
        $this->period($query, $data, 'created_at');

        return $query;
    }

    /**
     * Connexions de l'institution : celles ouvertes sur elle, et les échecs des comptes
     * qui en sont membres (un échec n'est rattaché à aucune institution).
     */
    private function loginQuery(): Builder
    {
        $institutionId = $this->context->id();
        $members = InstitutionUserMembership::query()->select('user_id');
        $emails = User::query()->whereIn('id', InstitutionUserMembership::query()->select('user_id'))->selectRaw('lower(email)');

        return LoginHistory::query()->where(function (Builder $q) use ($institutionId, $members, $emails) {
            $q->where('institution_id', $institutionId)
                ->orWhere(fn (Builder $q) => $q->whereNull('institution_id')->where(
                    fn (Builder $q) => $q->whereIn('user_id', $members)->orWhereIn(DB::raw('lower(email)'), $emails)
                ));
        });
    }

    private function period(Builder $query, array $data, string $column): void
    {
        if (! empty($data['from'])) {
            $query->where($column, '>=', $data['from']);
        }
        if (! empty($data['to'])) {
            $query->where($column, '<', date('Y-m-d', strtotime($data['to'].' +1 day')));
        }
    }

    /** Comptes à privilèges (administration) et part protégée par la double authentification. */
    private function mfaCoverage(): array
    {
        $privileged = User::query()
            ->whereIn('id', DB::table('user_roles')
                ->join('role_permissions', 'role_permissions.role_id', '=', 'user_roles.role_id')
                ->join('permissions', 'permissions.id', '=', 'role_permissions.permission_id')
                ->where('user_roles.institution_id', $this->context->id())
                ->whereIn('permissions.code', config('cousp.mfa_privileged_permissions', []))
                ->select('user_roles.user_id'))
            ->get(['id', 'name', 'two_factor_confirmed_at', 'two_factor_secret']);

        return [
            'privileged' => $privileged->count(),
            'protected' => $privileged->filter(fn (User $u) => $u->hasTwoFactor())->count(),
            'unprotected' => $privileged->reject(fn (User $u) => $u->hasTwoFactor())->map(fn ($u) => ['id' => $u->id, 'name' => $u->name])->values(),
        ];
    }

    /* ---------------- Présentation ---------------- */

    /** @return array<string, string> entity_id => libellé */
    private function entityLabels(Collection $logs): array
    {
        $labels = [];

        foreach ($logs->whereNotNull('entity_id')->groupBy('entity_type') as $type => $group) {
            if (! isset(self::ENTITY_LABELS[$type])) {
                continue;
            }
            [, $columns] = self::ENTITY_LABELS[$type];
            $model = new $type;
            $query = $type::query();
            if (in_array(SoftDeletes::class, class_uses_recursive($type), true)) {
                $query->withTrashed();
            }
            $rows = $this->context->withoutIsolation(fn () => $query
                ->when($model->getTable() !== 'users' && $model->getTable() !== 'institutions', fn ($q) => $q->where('institution_id', $this->context->id()))
                ->whereIn($model->getKeyName(), $group->pluck('entity_id')->unique()->all())
                ->get([$model->getKeyName(), ...$columns]));

            foreach ($rows as $row) {
                $labels[$row->getKey()] = implode(' · ', array_filter(array_map(fn ($c) => $row->{$c}, $columns)));
            }
        }

        return $labels;
    }

    private function presentLog(AuditLog $log, array $labels): array
    {
        return [
            'id' => $log->id,
            'action' => $log->action,
            'action_label' => self::label('actions', $log->action),
            'module' => explode('.', $log->action)[0],
            'sensitive' => self::isSensitive($log->action),
            'user' => $log->user ? ['id' => $log->user->id, 'name' => $log->user->name] : null,
            'entity_type' => self::ENTITY_LABELS[$log->entity_type][0] ?? ($log->entity_type ? class_basename($log->entity_type) : null),
            'entity_type_label' => isset(self::ENTITY_LABELS[$log->entity_type]) ? self::label('entities', self::ENTITY_LABELS[$log->entity_type][0]) : null,
            'entity_id' => $log->entity_id,
            'entity_label' => $log->entity_id ? ($labels[$log->entity_id] ?? null) : null,
            'old_values' => $log->old_values,
            'new_values' => $log->new_values,
            'ip_address' => $log->ip_address,
            'device' => self::device($log->user_agent),
            'created_at' => $log->created_at?->toIso8601ZuluString(),
        ];
    }

    /** Traduction d'un code ; le code lui-même s'il n'est pas traduit. */
    public static function label(string $group, string $code): string
    {
        // Les codes d'action contiennent un point : lecture dans le tableau, pas par clé pointée.
        $labels = __("audit.{$group}");

        return is_array($labels) && isset($labels[$code]) ? $labels[$code] : $code;
    }

    public static function isSensitive(string $action): bool
    {
        foreach (self::SENSITIVE_PREFIXES as $prefix) {
            if (str_starts_with($action, $prefix)) {
                return true;
            }
        }

        return false;
    }

    /** Appareil lisible à partir de l'en-tête User-Agent. */
    public static function device(?string $agent): ?string
    {
        if (! $agent) {
            return null;
        }
        $os = match (true) {
            str_contains($agent, 'Android') => 'Android',
            str_contains($agent, 'iPhone') || str_contains($agent, 'iPad') => 'iOS',
            str_contains($agent, 'Windows') => 'Windows',
            str_contains($agent, 'Mac OS') => 'macOS',
            str_contains($agent, 'Linux') => 'Linux',
            default => null,
        };
        $app = match (true) {
            str_contains($agent, 'Expo') || str_contains($agent, 'okhttp') || str_contains($agent, 'CFNetwork') => 'Application mobile',
            str_contains($agent, 'Edg/') => 'Edge',
            str_contains($agent, 'Firefox/') => 'Firefox',
            str_contains($agent, 'Chrome/') => 'Chrome',
            str_contains($agent, 'Safari/') => 'Safari',
            str_contains($agent, 'node') || str_contains($agent, 'undici') => 'Application web',
            default => null,
        };

        return trim(implode(' · ', array_filter([$app, $os]))) ?: mb_substr($agent, 0, 60);
    }

    private function exportLogs(Builder $query, array $data): Response
    {
        $logs = $query->limit(self::EXPORT_LIMIT)->get();
        $labels = $this->entityLabels($logs);
        $tz = $this->context->institution()?->timezone ?? 'UTC';

        $this->audit->log('audit.exported', null, [], ['count' => $logs->count(), 'filters' => collect($data)->except(['format', 'per_page'])->filter()->all()]);

        $rows = [[__('audit.date'), __('audit.user'), __('audit.action'), __('audit.element'), __('audit.details'), __('audit.ip'), __('audit.device')]];
        foreach ($logs as $log) {
            $p = $this->presentLog($log, $labels);
            $rows[] = [
                $log->created_at?->timezone($tz)->format('d/m/Y H:i:s'),
                $p['user']['name'] ?? __('audit.system'),
                $p['action_label'],
                trim(($p['entity_type_label'] ?? '').' '.($p['entity_label'] ?? '')),
                $log->new_values ? json_encode($log->new_values, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) : '',
                $log->ip_address,
                $p['device'],
            ];
        }

        return $this->xlsx->download([__('audit.sheet') => $rows], 'journal-audit-'.now()->timezone($tz)->format('Ymd-Hi').'.xlsx');
    }
}
