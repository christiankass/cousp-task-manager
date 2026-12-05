# Modèle de données

Base PostgreSQL 16 unique pour toutes les institutions. Identifiants UUID. Le schéma est défini
par les migrations de `backend/api/database/migrations` (source de vérité : en cas de doute,
lire la migration). Colonne `institution_id` = donnée propre à une institution, protégée par
Row Level Security (voir [securite-et-isolation.md](securite-et-isolation.md)).

## Vue d'ensemble

```
institutions ─┬─ institution_user_memberships ── users
              ├─ organization_units (arborescence parent_id, manager_id → users)
              │     └─ user_unit_memberships ── users
              ├─ roles (globaux si institution_id NULL) ── role_permissions ── permissions
              │     └─ user_roles (user, rôle, structure facultative)
              ├─ tasks ─┬─ task_assignments (responsable / collaborateurs)
              │         ├─ task_status_history, task_comments, task_attachments
              │         ├─ task_checklists ── task_checklist_items
              │         ├─ approval_workflows ── approval_steps
              │         ├─ parent_task_id → tasks (sous-tâches)
              │         └─ liens facultatifs : health_event, recommendation, recurrence
              ├─ approval_templates ── approval_template_steps
              ├─ task_recurrences
              ├─ health_events ── health_event_situation_reports
              ├─ meetings ─┬─ meeting_participants
              │            └─ recommendations → tasks (conversion)
              ├─ operational_missions ── mission_members  (task_id : tâche associée)
              ├─ notifications, device_tokens
              ├─ institution_settings
              └─ audit_logs, login_histories
```

## Identité et organisation

| Table | Rôle | Colonnes notables |
|---|---|---|
| `institutions` | Une institution (COUSP, INSP…) | `code` (unique, sert aux références et à la connexion), `timezone`, `default_language`, `status` |
| `users` | Compte de personne, commun à toutes ses institutions | `email` (unique), `password`, `preferred_language`, `is_platform_admin`, `status`, `two_factor_secret` et `two_factor_recovery_codes` (chiffrés), `two_factor_confirmed_at`, `invited_at`, `notification_preferences` (JSON : type → canal → oui/non) |
| `institution_user_memberships` | Appartenance d'un compte à une institution | `status` = `active` / `suspended` |
| `organization_units` | Structures (direction, division, service…) | `parent_id`, `unit_type` (`direction`, `division`, `department`, `service`, `cell`, `team`), `manager_id`, `is_active` |
| `user_unit_memberships` | Rattachement d'une personne à une structure | `membership_type`, `is_primary`, `started_at`, `ended_at` |
| `password_reset_tokens`, `user_invitation_tokens` | Liens de réinitialisation et d'activation (jeton haché, durée limitée) | |
| `personal_access_tokens` | Jetons de connexion Sanctum | `institution_id` (**institution du jeton**), `expires_at` |

## Rôles et permissions

| Table | Rôle |
|---|---|
| `permissions` | Liste fermée de codes (`tasks.create`, `audit.view`…), créée par `RbacSeeder` |
| `roles` | Rôles système (`institution_id` NULL) ou propres à une institution |
| `role_permissions` | Permissions d'un rôle |
| `user_roles` | Rôle donné à une personne, pour toute l'institution (`organization_unit_id` NULL) ou pour une structure et ses sous-structures |

## Tâches

| Table | Rôle | Colonnes notables |
|---|---|---|
| `tasks` | Tâche | `reference` (`<CODE>-<année>-<n° sur 6 chiffres>`, ex. `COUSP-2026-000042`), `organization_unit_id`, `parent_task_id`, `task_type`, `priority`, `status`, `approval_status`, `progress` (0–100), `start_at`, `due_at`, `submitted_at`, `completed_at`, `validated_at`, `health_event_id`, `recommendation_id`, `recurrence_id` + `occurrence_on`, `deleted_at` (archivage) |
| `task_assignments` | Personnes affectées | `assignment_role` = `responsible` (un seul) ou `collaborator` |
| `task_status_history` | Historique de la tâche | `event` (changement de statut, `due_date_changed`, `transferred`, affectation…), `previous_status`, `new_status`, `reason`, `details` (JSON) |
| `task_comments` | Commentaires | `mentions` (JSON : identifiants des personnes mentionnées) |
| `task_checklists` | Listes de contrôle d'une tâche | `title`, `is_required` (bloque la soumission tant qu'elle n'est pas complète), `position` |
| `task_checklist_items` | Éléments d'une liste | `title`, `is_completed`, `completed_by`, `completed_at`, `position` |
| `task_attachments` | Pièces jointes | `file_name`, `mime_type`, `file_size`, `storage_path`, `checksum` (SHA-256), `scan_status` (`clean`, `pending`, `skipped`), `scanned_at` |
| `task_recurrences` | Modèle de tâche récurrente | `frequency` (`daily`, `weekly`, `monthly`), `interval`, `weekdays`, `day_of_month`, `due_time`, `lead_days`, `starts_on`, `ends_on`, `next_occurrence_on`, `responsible_id`, `collaborator_ids` |
| `task_reference_counters`, `reference_counters` | Compteurs annuels des références, par institution | |

**Valeurs**

- `task_type` : `administrative`, `operational`
- `priority` : `low`, `normal`, `high`, `critical`
- `status` : `todo`, `in_progress`, `on_hold`, `submitted`, `validated`, `rejected`
- `approval_status` : `none`, `pending`, `approved`, `rejected`

**Changements de statut autorisés** à la main (`PATCH /tasks/{id}/status`) :
`todo` → `in_progress` ou `on_hold` ; `in_progress` → `on_hold` ou `todo` ;
`on_hold` → `in_progress` ; `rejected` → `in_progress`.
`submitted` et `validated` ne s'obtiennent que par le circuit de validation
(`/submit`, `/approve`) ; un rejet renvoie la tâche à `rejected`.

## Validation hiérarchique

| Table | Rôle |
|---|---|
| `approval_templates` + `approval_template_steps` | Circuits configurables, par type de tâche et/ou structure. Type d'étape : `unit_manager`, `parent_unit_manager`, `role`, `user` |
| `approval_workflows` | Circuit en cours pour une tâche (`current_step`, `status`) |
| `approval_steps` | Étapes concrètes (`status` : `pending`, `approved`, `rejected`, `skipped` ; `decision`, `decided_by`, `comments`) |

## Coordination (lot 3)

| Table | Rôle | Valeurs |
|---|---|---|
| `health_events` | Urgence sanitaire | `event_type` : `cholera`, `measles`, `mpox`, `hemorrhagic_fever`, `flood`, `other` ; `severity` : `low`, `moderate`, `high`, `critical` ; `status` : `active`, `monitoring`, `closed` |
| `health_event_situation_reports` | Rapports de situation (sitreps) datés | |
| `meetings` | Réunion | `meeting_type` : `coordination`, `technical`, `management`, `crisis`, `other` ; `status` : `planned`, `held`, `cancelled` |
| `meeting_participants` | Participants internes (`user_id`) ou externes (`external_name`, `organization`) | `attendance` : `invited`, `present`, `absent`, `excused` |
| `recommendations` | Recommandation numérotée d'une réunion | `status` : `open`, `converted`… ; liée aux tâches créées (`tasks.recommendation_id`) |
| `operational_missions` | Mission de terrain, liée à une tâche (`task_id`) | `report`, `report_submitted_at`, position facultative `report_latitude`, `report_longitude`, `report_location_accuracy`, `report_location_captured_at` |
| `mission_members` | Équipe de mission | `participation_status` |

## Notifications, paramètres, sécurité

| Table | Rôle |
|---|---|
| `notifications` | Notifications dans l'application (`notification_type`, `related_entity_type/id`, `read_at`) |
| `device_tokens` | Jetons push Expo des téléphones (`platform`, `last_seen_at`) |
| `institution_settings` | Paramètres de l'institution (`values` JSON), surchargent la configuration du serveur |
| `audit_logs` | Journal d'audit **en ajout seul** : un déclencheur PostgreSQL interdit toute modification ou suppression |
| `login_histories` | Toutes les tentatives de connexion (réussies ou non, motif, IP, navigateur) |

Tables techniques Laravel : `cache`, `cache_locks`, `jobs`, `job_batches`, `failed_jobs`, `sessions`.
