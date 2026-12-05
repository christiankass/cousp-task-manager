# Sécurité et isolation des institutions

## 1. Isolation multi-institution

Toutes les institutions partagent une même base. Une institution ne doit **jamais** voir ni
modifier les données d'une autre. Trois barrières indépendantes le garantissent.

### Barrière 1 : le jeton de connexion

À la connexion, l'institution choisie est enregistrée sur le jeton
(`personal_access_tokens.institution_id`). Le middleware `ResolveInstitution` lit cette valeur ;
le client ne peut pas la changer par un en-tête ou un paramètre. L'accès est refusé
(`INSTITUTION_FORBIDDEN`) si l'institution est inactive, ou si la personne est suspendue ou n'en est
plus membre. Suspendre un compte révoque ses jetons pour cette institution.

### Barrière 2 : le filtre applicatif

Chaque modèle portant `institution_id` utilise le trait `App\Models\Concerns\BelongsToInstitution` :

- toute requête Eloquent est filtrée sur l'institution active de `TenantContext` ;
- toute création reçoit automatiquement `institution_id` ;
- sans institution active (et hors dérogation), aucune ligne n'est renvoyée.

Les clés étrangères composites (`institution_id`, `id`) empêchent en plus de rattacher une ligne
à un parent d'une autre institution (ex. une affectation vers une tâche étrangère).

Un identifiant d'une autre institution donne donc **404** (et non 403) : on ne révèle pas son existence.

### Barrière 3 : PostgreSQL Row Level Security (RLS)

Même une requête SQL écrite à la main, ou une erreur dans le code, ne peut pas franchir l'isolation.
`TenantContext` pose deux paramètres de session PostgreSQL à chaque changement de contexte :

| Paramètre | Valeur |
|---|---|
| `app.institution_id` | UUID de l'institution active (vide sinon) |
| `app.bypass_rls` | `on` uniquement pour les traitements système |

Chaque table d'institution porte la politique :

```sql
ALTER TABLE <table> ENABLE ROW LEVEL SECURITY;
ALTER TABLE <table> FORCE ROW LEVEL SECURITY;   -- s'applique aussi au propriétaire des tables
CREATE POLICY tenant_isolation ON <table>
  USING      (current_setting('app.bypass_rls', true) = 'on'
              OR institution_id::text = current_setting('app.institution_id', true))
  WITH CHECK (current_setting('app.bypass_rls', true) = 'on'
              OR institution_id::text = current_setting('app.institution_id', true));
```

Tables protégées (migrations `*_enable_row_level_security*.php` et migrations ultérieures) :
`organization_units`, `user_unit_memberships`, `user_roles`, `institution_user_memberships`,
`task_reference_counters`, `tasks`, `task_assignments`, `task_status_history`, `task_comments`,
`task_attachments`, `approval_templates`, `approval_workflows`, `approval_steps`, `notifications`,
`device_tokens`, `reference_counters`, `health_events`, `health_event_situation_reports`, `meetings`,
`meeting_participants`, `recommendations`, `operational_missions`, `mission_members`,
`task_recurrences`, `institution_settings`, `task_checklists`, `task_checklist_items`.

`audit_logs` et `login_histories` (dont `institution_id` peut être vide, ex. échec de connexion
avant identification de l'institution) sont filtrés par l'application.

**Toute nouvelle table d'institution doit recevoir cette politique dans sa migration**, et un test
d'isolation correspondant.

#### Conditions indispensables

- L'utilisateur PostgreSQL de l'application **ne doit pas être super-utilisateur** ni avoir
  l'attribut `BYPASSRLS` : un super-utilisateur ignore toujours RLS. Le guide de déploiement crée
  un rôle ordinaire ; la CI fait de même pour que les tests vérifient réellement RLS.
- `TENANCY_RLS_ENABLED=true` (valeur par défaut).

#### Dérogations contrôlées

`TenantContext::withoutIsolation(fn)` et `TenantContext::runAs($institution, fn)` servent aux
seuls traitements système : identification du compte à la connexion, commandes planifiées
(qui parcourent les institutions une par une), administration de plateforme, migrations et seeders.
Le contexte précédent est toujours restauré, y compris en cas d'erreur. `IsolateTenant`
réinitialise le contexte au début de chaque requête.

## 2. Rôles et permissions

Un rôle est attribué (`user_roles`) **soit à l'institution entière, soit à une structure** ; dans
ce second cas il vaut pour la structure et toutes ses sous-structures.

| Rôle (code) | Permissions |
|---|---|
| Administrateur institutionnel (`institution_admin`) | org_units.view/manage, users.view/manage, roles.assign, settings.manage, audit.view, tasks.view_own/view_all/create/assign/execute, workflow.manage, reports.view/export |
| Coordonnateur général (`general_coordinator`) | org_units.view, users.view, audit.view, tasks.view_own/view_all/create/assign/execute/validate/delete, meetings.manage, health_events.manage, reports.view/export |
| Responsable de direction (`director`) | org_units.view, users.view, tasks.view_own/view_unit/create/assign/execute/validate/delete, meetings.manage, reports.view/export |
| Chef de service (`unit_head`) | org_units.view, users.view, tasks.view_own/view_unit/create/assign/execute/validate, reports.view |
| Agent / Exécutant (`agent`) | org_units.view, tasks.view_own, tasks.execute |
| Contrôleur / Validateur (`validator`) | org_units.view, tasks.view_own/view_unit/validate |
| Observateur (`observer`) | org_units.view, reports.view |

Le super administrateur de plateforme (`users.is_platform_admin`) gère les institutions
(`/platform/institutions`) ; ces routes travaillent sans institution active.

Source : `database/seeders/RbacSeeder.php`. Contrôle : middleware `permission:` pour les accès
globaux, `App\Services\Tasks\TaskAccess` pour les droits par structure.

### Visibilité des tâches (`TaskAccess::visibleQuery`)

Une personne voit une tâche si au moins une condition est vraie :

- elle a `tasks.view_all` (ou `tasks.view_unit` / `tasks.validate` sur toute l'institution) ;
- elle l'a créée, y est affectée, ou est valideur d'une de ses étapes ;
- la tâche appartient à une structure où elle a `tasks.view_unit` ou `tasks.validate`.

Modifier, réaffecter, reporter, transférer : créateur ou `tasks.assign` sur la structure.
Exécuter (statut, avancement, cocher les listes de contrôle) : responsable ou collaborateur.
Seul un gestionnaire peut rendre une liste de contrôle obligatoire (ou ne plus l'être), ou supprimer une liste obligatoire ou un de ses éléments.
On ne peut mentionner (« @ ») que des personnes qui voient déjà la tâche. Le responsable peut déléguer
(ajouter des collaborateurs) sans autre permission.

## 3. Validation hiérarchique

`App\Services\Tasks\ApprovalService` :

- le **serveur seul** détermine le circuit et les valideurs de l'étape en cours ; aucun identifiant
  de valideur n'est accepté du client ;
- circuit choisi : celui de la tâche, sinon le modèle le plus spécifique (type et structure), sinon par
  défaut le responsable de la structure (en remontant l'arborescence), à défaut le créateur ;
- **le responsable d'une tâche ne peut jamais valider son propre travail** (on remonte au responsable suivant) ;
- une tâche ne peut pas être soumise tant qu'une liste de contrôle obligatoire n'est pas entièrement cochée ;
- un rejet ou une demande de correction exige un motif, historisé, et renvoie la tâche à l'exécution.

## 4. Authentification

- Mots de passe : 10 caractères minimum, majuscules, minuscules, chiffres et symboles (bcrypt).
- 5 échecs → compte verrouillé 15 minutes ; toutes les tentatives sont tracées dans `login_histories`.
- Jetons Sanctum valables 8 h (`SANCTUM_TOKEN_EXPIRATION`). Côté web, le jeton reste dans un
  cookie httpOnly sur le serveur Next.js ; côté mobile, dans le stockage sécurisé du téléphone.
- Mot de passe oublié : lien valable 60 minutes ; la réponse ne révèle pas si l'adresse existe.
- Invitation : lien d'activation valable 7 jours (`INVITATION_EXPIRE_MINUTES`) ; avant activation, le
  compte a un mot de passe aléatoire que personne ne connaît. Les jetons des deux liens sont stockés hachés.
- Double authentification (TOTP, compatible Google / Microsoft Authenticator) avec codes de secours ;
  secret et codes chiffrés en base (`APP_KEY`). Après le mot de passe, un `challenge_token` valable
  5 minutes est échangé contre le jeton définitif. Pour les comptes à privilèges
  (`users.manage`, `roles.assign`, `settings.manage`, `workflow.manage`, super administrateur), elle
  peut être rendue obligatoire par `MFA_ENFORCE_PRIVILEGED=true` ou dans les paramètres de l'institution.
- Limites d'appels : connexion 20/min, mot de passe oublié 5/min, réinitialisation et activation 10/min.

## 5. Fichiers déposés

- Types acceptés : pdf, doc(x), xls(x), ppt(x), csv, txt, jpg, jpeg, png, zip ; taille maximale
  `ATTACHMENTS_MAX_KB` (20 Mo par défaut), réductible par institution.
- **Antivirus ClamAV** (`App\Services\Security\ClamAvScanner`, protocole clamd `INSTREAM`) avant tout
  enregistrement. Fichier infecté → refusé (`FILE_INFECTED`), rien n'est conservé, événement
  d'audit `task.attachment_virus_detected`. Antivirus injoignable : refus (`ANTIVIRUS_UNAVAILABLE`) si
  `ANTIVIRUS_REQUIRED=true`, sinon fichier accepté en `pending` puis analysé par `attachments:scan-pending`.
- Fichiers stockés hors du dossier public, servis uniquement via l'API après contrôle de visibilité,
  avec `X-Content-Type-Options: nosniff`. Empreinte SHA-256 conservée. Chaque téléchargement est journalisé.
- La limite de flux de clamd est 25 Mo : `ATTACHMENTS_MAX_KB` doit rester en dessous.

## 6. Journal d'audit

`App\Services\AuditLogger` enregistre les actions sensibles (connexions, comptes, rôles, tâches,
validations, exports, paramètres, antivirus…) avec auteur, valeurs avant / après, IP et navigateur.
Un déclencheur PostgreSQL (`audit_logs_no_update_delete`) interdit toute modification ou suppression :
le journal est en ajout seul. Consultation et export : menu « Audit et sécurité » (`audit.view`).

## 7. Points de vigilance pour l'exploitation

- Ne jamais connecter l'application avec un rôle PostgreSQL super-utilisateur.
- Conserver `APP_KEY` en lieu sûr : sans elle, les secrets de double authentification sont illisibles.
- `APP_DEBUG=false` en production.
- `TRUSTED_PROXIES` limité aux réseaux internes des conteneurs, pour que l'IP enregistrée soit la vraie.
