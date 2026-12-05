# API REST

Base : `/api/v1` (ex. `https://cousp.example.org/api/v1`). Toutes les routes sont dans
`backend/api/routes/api.php`. Contrôle de santé sans authentification : `GET /up`.

## Conventions

### Authentification

1. `POST /auth/login` avec `email`, `password`, et `institution_code` si la personne appartient
   à plusieurs institutions (sinon `INSTITUTION_REQUIRED`).
2. Réponse : `access_token` (jeton Sanctum), `expires_at`, `user`, `institution`.
   Si la double authentification est active : `mfa_required: true` et un `challenge_token` ;
   appeler alors `POST /auth/mfa/verify` avec `challenge_token` et `code` (ou `recovery_code`).
3. Envoyer ensuite `Authorization: Bearer <jeton>` sur chaque appel.

Le jeton est **lié à une institution** : toutes les données renvoyées appartiennent à celle-ci.
Changer d'institution impose une nouvelle connexion. Durée de vie : `SANCTUM_TOKEN_EXPIRATION`
(480 min par défaut). Après 5 échecs, le compte est verrouillé 15 minutes.

### Langue

En-tête `Accept-Language: fr|en` avant connexion ; ensuite la langue préférée de l'utilisateur,
à défaut celle de l'institution. La réponse porte `Content-Language`.

### Format des réponses

Succès :

```json
{
  "success": true,
  "message": "Opération réussie.",
  "data": { },
  "meta": {
    "timestamp": "2026-12-05T08:00:00Z",
    "pagination": { "page": 1, "per_page": 20, "total": 134, "last_page": 7 }
  }
}
```

Erreur :

```json
{ "success": false, "message": "…", "code": "VALIDATION_ERROR", "errors": { "title": ["…"] } }
```

| Code | HTTP | Signification |
|---|---|---|
| `VALIDATION_ERROR` | 422 | Données invalides (`errors` détaille par champ) |
| `UNAUTHENTICATED` | 401 | Jeton absent, expiré ou révoqué |
| `INVALID_CREDENTIALS`, `ACCOUNT_INACTIVE` | 401/403 | Connexion refusée |
| `INSTITUTION_REQUIRED` | 422 | Préciser `institution_code` à la connexion |
| `INSTITUTION_FORBIDDEN` | 403 | Institution du jeton inactive, ou compte suspendu / retiré de l'institution |
| `MFA_INVALID`, `MFA_EXPIRED` | 401/422 | Code de double authentification faux ou délai dépassé |
| `MFA_SETUP_REQUIRED` | 403 | Compte à privilèges devant d'abord activer la double authentification |
| `FORBIDDEN` | 403 | Permission manquante |
| `NOT_FOUND` | 404 | Inexistant **ou appartenant à une autre institution** |
| `FILE_INFECTED` | 422 | Fichier refusé par l'antivirus |
| `ANTIVIRUS_UNAVAILABLE` | 503 | Antivirus injoignable alors qu'il est obligatoire |
| `TOO_MANY_REQUESTS` | 429 | Limite d'appels atteinte |
| `HTTP_ERROR` | variable (ex. 409) | Action impossible dans l'état actuel (ex. liste de contrôle obligatoire incomplète) |
| `SERVER_ERROR` | 500 | Erreur interne (détail dans les journaux du serveur) |

Dates : ISO 8601 en UTC. Identifiants : UUID. Listes paginées : `page`, `per_page` (20 par défaut).

## Points d'entrée

« Permission » = code de permission requis (voir [securite-et-isolation.md](securite-et-isolation.md)).
« Visibilité » = la ressource doit être visible par l'utilisateur selon ses rôles et structures.

### Authentification et compte

| Méthode | Chemin | Accès | Notes |
|---|---|---|---|
| POST | `/auth/login` | public (20/min) | `email`, `password`, `institution_code?`, `device_name?` |
| POST | `/auth/mfa/verify` | public (20/min) | `challenge_token`, `code` ou `recovery_code` |
| POST | `/auth/forgot-password` | public (5/min) | `email` ; réponse identique que le compte existe ou non |
| POST | `/auth/reset-password` | public (10/min) | `email`, `token`, `password` (+ confirmation) |
| POST | `/auth/accept-invitation` | public (10/min) | `email`, `token`, `password` : active un compte invité |
| POST | `/auth/logout` | connecté | Révoque le jeton courant |
| GET | `/auth/me` | connecté | Utilisateur, institution, `permissions`, état de la double authentification |
| GET | `/auth/institutions` | connecté | Institutions dont la personne est membre |
| PUT | `/auth/preferences` | connecté | `preferred_language` |
| GET, PUT | `/notification-preferences` | connecté | Choix par type de notification et par canal : `preferences.<type>.<canal>` = vrai/faux, canaux `in_app`, `email`, `push`. Les tâches critiques restent toujours visibles dans l'application. |
| POST | `/auth/change-password` | connecté | `current_password`, `password` |
| GET | `/auth/mfa` | connecté | État de la double authentification |
| POST | `/auth/mfa/setup`, `/auth/mfa/confirm`, `/auth/mfa/disable` | connecté | Secret + QR code, confirmation par code, désactivation |

### Administration de plateforme

| Méthode | Chemin | Accès |
|---|---|---|
| GET, POST | `/platform/institutions` | super administrateur de plateforme (`is_platform_admin`) |
| GET, PUT | `/platform/institutions/{id}` | idem |

### Organisation et utilisateurs

| Méthode | Chemin | Permission |
|---|---|---|
| GET | `/organization-units` (`?tree=1` pour l'arborescence), `/organization-units/{id}`, `/organization-units/{id}/members` | `org_units.view` ou `org_units.manage` |
| POST, PUT, DELETE | `/organization-units`, `/organization-units/{id}` | `org_units.manage` |
| POST, DELETE | `/organization-units/{id}/members`, `/organization-units/{id}/members/{userId}` | `org_units.manage` |
| GET | `/users` (`status`, recherche), `/users/{id}` | `users.view` ou `users.manage` |
| POST | `/users` | `users.manage` — `name`, `email`, `organization_unit_id`, `role_code`, `send_invitation` (e-mail d'activation au lieu d'un mot de passe) |
| PUT | `/users/{id}` | `users.manage` |
| PATCH | `/users/{id}/status` | `users.manage` — `active` ou `suspended` (suspendre révoque les jetons) |
| POST | `/users/{id}/invitation` | `users.manage` — renvoyer l'invitation |
| POST, DELETE | `/users/{id}/roles`, `/users/{id}/roles/{assignmentId}` | `roles.assign` — `role_code`, `organization_unit_id?` |

### Tâches

| Méthode | Chemin | Accès | Notes |
|---|---|---|---|
| GET | `/tasks` | visibilité | Filtres : `status`, `priority`, `task_type`, `organization_unit_id`, `assignee=me`, `overdue`, `parent_task_id`, `root=1`, `search`, `due_from`, `due_to`, `sort` (ex. `-due_at`) |
| POST | `/tasks` | `tasks.create` (+ `tasks.assign` pour confier à autrui) | `title`, `organization_unit_id`, `assignees[]` (`user_id`, `role` = `responsible`/`collaborator`), `due_at`, `priority`, `task_type`, `parent_task_id?` (sous-tâche), `health_event_id?`, `approval_template_id?` |
| GET | `/tasks/{id}` | visibilité | Inclut les sous-tâches |
| PUT | `/tasks/{id}` | créateur ou `tasks.assign` sur la structure | Changer `due_at` d'une tâche qui en avait une exige `due_at_reason` (report d'échéance). Changer `organization_unit_id` = transfert, motif `transfer_reason`. Tout est historisé. |
| DELETE | `/tasks/{id}` | `tasks.delete` | Archivage (`reason?`) |
| PATCH | `/tasks/{id}/status` | responsable ou collaborateur | `status`, `reason?` ; transitions contrôlées (voir modèle de données) |
| PATCH | `/tasks/{id}/progress` | responsable ou collaborateur | `progress` 0–100 |
| POST | `/tasks/{id}/assignments` | gestionnaire, ou le responsable lui-même (délégation) | `user_id`, `role` |
| DELETE | `/tasks/{id}/assignments/{assignmentId}` | gestionnaire | |
| GET | `/tasks/{id}/history` | visibilité | Journal des changements (statut, report, transfert, affectations…) |
| GET, POST | `/tasks/{id}/comments` | visibilité | `content`, `mentions[]` (jusqu'à 20 identifiants) : les personnes mentionnées reçoivent une notification `task_mentioned` |
| GET | `/tasks/{id}/mentionable` | visibilité | Personnes que l'on peut mentionner : membres actifs de l'institution qui voient la tâche |
| GET, POST | `/tasks/{id}/checklists` | gestionnaire, responsable ou collaborateur | Listes de contrôle : `title`, `items[]`, `is_required` (seul un gestionnaire peut rendre une liste obligatoire) |
| PUT, DELETE | `/tasks/{id}/checklists/{checklistId}` | idem | Seul un gestionnaire peut changer le caractère obligatoire, ou supprimer une liste obligatoire (ou un de ses éléments) |
| POST | `/tasks/{id}/checklists/{checklistId}/items` | idem | `title` |
| PATCH, DELETE | `/tasks/{id}/checklist-items/{itemId}` | idem | `title`, `is_completed` |
| GET, POST | `/tasks/{id}/attachments` | visibilité | Envoi `multipart/form-data`, champ `file`. Analyse antivirus avant enregistrement. |
| GET | `/tasks/{id}/attachments/{attachmentId}` | visibilité | Téléchargement (journalisé). Un fichier infecté n'est jamais enregistré. |
| POST | `/tasks/{id}/submit` | responsable principal | Soumission à validation, `comment?`. Refusée (409) tant qu'une liste de contrôle obligatoire n'est pas entièrement cochée. |
| GET | `/tasks/{id}/approvals` | visibilité | Circuit et étapes |
| POST | `/tasks/{id}/approve` | valideur de l'étape en cours | `comments?` |
| POST | `/tasks/{id}/reject`, `/tasks/{id}/request-correction` | valideur de l'étape en cours | `comments` obligatoire ; la tâche repasse en exécution |
| GET, POST | `/task-recurrences` | `tasks.create` sur la structure (+ `tasks.assign` pour confier à autrui) | Séries récurrentes : `frequency`, `interval`, `weekdays`, `day_of_month`, `due_time`, `lead_days`, `starts_on`, `ends_on`, `responsible_id`, `collaborator_ids` |
| PUT, DELETE | `/task-recurrences/{id}` | idem | |
| GET | `/approval-templates` | `workflow.manage` ou `tasks.create` | Circuits de validation |
| POST, PUT | `/approval-templates`, `/approval-templates/{id}` | `workflow.manage` | Étapes : `unit_manager`, `parent_unit_manager`, `role`, `user` |

### Urgences sanitaires, réunions, missions

| Méthode | Chemin | Accès |
|---|---|---|
| GET | `/health-events`, `/health-events/{id}` | connecté (filtres `status`, `event_type`, `search`) |
| POST | `/health-events` | `health_events.manage` |
| PUT | `/health-events/{id}` ; POST `/close`, `/situation-reports`, `/tasks` | `health_events.manage` ou coordonnateur désigné de l'événement |
| GET | `/meetings`, `/meetings/{id}` | connecté (le détail inclut les recommandations de la réunion précédente) |
| POST | `/meetings` | `meetings.manage` |
| PUT | `/meetings/{id}` | `meetings.manage`, ou président, secrétaire ou créateur de la réunion |
| POST, PATCH, DELETE | `/meetings/{id}/participants…` | idem (participants internes ou externes, présence) |
| POST | `/meetings/{id}/recommendations` | idem |
| GET | `/recommendations` | connecté (filtres `meeting_id`, `organization_unit_id`, `execution_status`) |
| PUT | `/recommendations/{id}` | `meetings.manage`, ou président, secrétaire ou créateur de la réunion |
| POST | `/recommendations/{id}/convert-to-task` | idem — crée la tâche liée |
| GET | `/missions`, `/missions/{id}` | connecté |
| POST | `/missions`, `/missions/{id}/members` | `health_events.manage` |
| POST | `/missions/{id}/report` | chef de mission uniquement — `report`, `location?` (`latitude`, `longitude`, `accuracy`, `captured_at`) |

### Notifications et appareils

| Méthode | Chemin | Notes |
|---|---|---|
| GET | `/notifications`, `/notifications/unread-count` | Ses propres notifications |
| POST | `/notifications/read-all` | |
| PATCH | `/notifications/{id}/read` | |
| POST, DELETE | `/devices` | Enregistre / retire le jeton push du téléphone (`token`, `platform`) |

### Rapports, tableau de bord, documents, audit, paramètres

| Méthode | Chemin | Permission | Notes |
|---|---|---|---|
| GET | `/dashboard/overview`, `/dashboard/overdue` | tâches visibles | Indicateurs et tâches en retard |
| GET | `/reports/tasks` | `reports.view` ; `reports.export` pour les fichiers | `format=json|xlsx|pdf`, `from`, `to`, `organization_unit_id`, `task_type`, `health_event_id` |
| GET | `/reports/meetings/{id}`, `/reports/health-events/{id}` | idem | Compte rendu PDF de réunion, rapport d'urgence |
| GET | `/documents` | tâches visibles | Pièces jointes de toutes les tâches visibles ; filtres `q`, `category` (`pdf`, `word`, `excel`, `presentation`, `image`, `archive`), `organization_unit_id`, `uploaded_by`, `task_type`, `from`, `to`, `mine` |
| GET | `/audit/summary`, `/audit/modules` | `audit.view` | Synthèse sécurité |
| GET | `/audit/logs` | `audit.view` | Journal ; filtres `q`, `module`, `user_id`, `entity_id`, `sensitive`, `from`, `to` ; `format=xlsx` pour exporter (l'export est lui-même journalisé) |
| GET | `/audit/logins` | `audit.view` | Historique des connexions (`status`, `from`, `to`) |
| GET, PUT | `/settings` | `settings.manage` | Nom, fuseau horaire, langue de l'institution ; e-mails de notification, délai « échéance proche », double authentification obligatoire, taille maximale des fichiers |

Chaque export de rapport et chaque action sensible est inscrit au journal d'audit.
