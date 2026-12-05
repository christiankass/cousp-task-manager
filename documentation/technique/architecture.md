# Architecture

## Vue d'ensemble

```
 Navigateur ──HTTPS──▶ Nginx ──▶ Web (Next.js 15) ──relais /api/proxy──▶ API (Laravel 13) ──▶ PostgreSQL 16
                                                                          │                    (RLS)
 Application mobile (Expo) ──HTTPS──▶ Nginx ──────────────── /api/v1 ────▶│
                                                                          ├──▶ Redis (cache, file d'attente)
                                                                          ├──▶ ClamAV (analyse des fichiers)
                                                                          ├──▶ SMTP (e-mails)
                                                                          └──▶ Expo Push (notifications mobiles)
```

| Composant | Rôle | Dossier |
|---|---|---|
| API | Toute la logique métier, les droits et l'accès aux données. Seule à parler à la base. | `backend/api` |
| Web | Interface navigateur. Ne détient aucune règle métier : relaie les appels vers l'API. | `apps/web` |
| Mobile | Application Android/iOS (Expo) : tâches, validation, photos, missions, notifications push. | `apps/mobile` |
| PostgreSQL | Données de toutes les institutions dans une base unique, cloisonnées par Row Level Security. | — |
| Redis | Cache et file d'attente des traitements différés (e-mails, push). | — |
| ClamAV | Antivirus des pièces jointes (service `clamav`, port 3310). | — |
| Nginx | Point d'entrée HTTPS, certificats Let's Encrypt (`certbot`). | `infrastructure/nginx`, `infrastructure/production` |

En production (`docker-compose.prod.yml`) l'API est déployée en trois conteneurs à partir de la même image :
`api` (requêtes HTTP), `scheduler` (`php artisan schedule:work`) et `queue` (`php artisan queue:work`).
La démonstration locale (`docker-compose.demo.yml`) ajoute Mailpit pour lire les e-mails.

## Parcours d'une requête

1. **Web** : le navigateur appelle `/api/proxy/<chemin>`. Le serveur Next.js
   (`apps/web/src/app/api/proxy/[...path]/route.ts`) lit le jeton dans un cookie httpOnly,
   ajoute `Authorization: Bearer …`, l'adresse IP réelle du client, et relaie vers `/api/v1/<chemin>`.
   Le jeton n'est jamais lisible par le JavaScript du navigateur.
   **Mobile** : l'application appelle directement `/api/v1`, le jeton est conservé dans le
   stockage sécurisé du téléphone (`expo-secure-store`).
2. **Middleware de l'API**, dans l'ordre :
   - `IsolateTenant` : la requête démarre sans institution et sans dérogation à l'isolation ;
   - `SetLocale` : langue (`fr` ou `en`) selon l'en-tête `Accept-Language` ;
   - `auth:sanctum` : vérifie le jeton (durée de vie 8 h par défaut) ;
   - `ResolveInstitution` (alias `institution`) : l'institution active est **celle enregistrée sur le jeton**
     lors de la connexion ; elle est posée dans `TenantContext`, qui la transmet aussi à PostgreSQL ;
   - `RequireTwoFactor` (alias `mfa`) : bloque les comptes à privilèges sans double authentification quand elle est imposée ;
   - `RequirePermission` (alias `permission:code1,code2`) : au moins une des permissions requise.
3. **Contrôleur** (`app/Http/Controllers/Api/V1`) : validation des données, contrôle fin des droits
   (par exemple `TaskAccess` pour les tâches), puis appel d'un **service** (`app/Services`).
4. **Réponse** au format standard (`App\Support\ApiResponse`, voir [api.md](api.md)).

## Organisation du code de l'API

```
backend/api/
  app/
    Console/Commands/     Commandes planifiées et d'administration
    Enums/                Valeurs fermées : statuts, priorités, types
    Http/Controllers/Api/V1/   Un contrôleur par ressource
    Http/Middleware/      Isolation, permissions, double authentification, langue
    Http/Resources/       Mise en forme JSON des modèles
    Jobs/                 Traitements en file d'attente (SendPushNotification)
    Models/               Modèles Eloquent ; Concerns/BelongsToInstitution = filtre par institution
    Notifications/        E-mails (tâches, invitation, mot de passe oublié)
    Services/
      Tasks/              TaskService, TaskAccess (visibilité), ApprovalService (validation),
                          RecurrenceService, TaskHistory, génération des références
      Coordination/       Réunions et recommandations, missions
      Reports/            Indicateurs, export PDF et Excel
      Security/           Double authentification (TOTP), antivirus ClamAV
      Settings/           Paramètres de l'institution
      AuditLogger, Notifier, ReferenceGenerator
    Support/Tenancy/      TenantContext (institution active)
  database/migrations/    Schéma, politiques RLS, déclencheur d'audit
  database/seeders/       Rôles et permissions (RbacSeeder), données de démonstration
  lang/fr, lang/en        Messages renvoyés par l'API
  routes/api.php          Tous les points d'entrée
  routes/console.php      Planification
  tests/                  Tests automatisés (PostgreSQL obligatoire)
```

## Traitements de fond

| Traitement | Déclenchement | Fichier |
|---|---|---|
| Détection des échéances proches et des retards, notification des personnes concernées | toutes les 15 min | `DetectTaskDeadlines` |
| Création des occurrences des tâches récurrentes | toutes les heures | `GenerateRecurringTasks` |
| Analyse des pièces jointes restées « en attente » quand l'antivirus était indisponible | toutes les 10 min | `ScanPendingAttachments` |
| Envoi des e-mails et des notifications push | file d'attente Redis | `Notifications/*`, `Jobs/SendPushNotification` |

Les traitements planifiés travaillent hors du contexte d'une requête : ils passent
explicitement d'une institution à l'autre avec `TenantContext::runAs()` ou
`withoutIsolation()` (voir [securite-et-isolation.md](securite-et-isolation.md)).

## Notifications

`App\Services\Notifier` crée une notification dans l'application (table `notifications`),
puis, selon la configuration, envoie un e-mail (`MAIL_NOTIFICATIONS`) et une notification push
aux téléphones enregistrés (`device_tokens`, service Expo, `PUSH_NOTIFICATIONS`).
Chaque personne choisit, par type de notification, les canaux qu'elle reçoit
(`App\Services\NotificationPreferences`, colonne `users.notification_preferences`) ; une tâche
critique reste toujours visible dans l'application. Types : `task_assigned`, `task_updated`,
`task_due_soon`, `task_overdue`, `task_submitted`, `task_rejected`, `task_validated`,
`task_commented`, `task_mentioned`, `task_critical`.
Les e-mails contiennent des liens construits à partir de `WEB_URL`.

## Intégration continue

`.github/workflows` lance à chaque modification : les tests de l'API sur PostgreSQL avec un
rôle **non super-utilisateur** (pour que RLS soit réellement vérifié), le contrôle et la
compilation du web, le contrôle du mobile, et un job `demo` qui construit toute la pile Docker,
se connecte par le web et l'API et vérifie que l'antivirus détecte le fichier de test EICAR.
