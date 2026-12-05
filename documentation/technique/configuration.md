# Configuration et exploitation

Modèles de fichiers :

- développement : `backend/api/.env.example` ;
- production : `infrastructure/production/env.production.example` (à copier en `.env.production`
  à la racine, jamais publié) ;
- réglages métier : `backend/api/config/cousp.php` et `config/tenancy.php`.

Certains réglages peuvent ensuite être modifiés **par institution** dans le menu « Paramètres »
(`institution_settings`) ; la valeur du serveur sert de valeur par défaut et, pour la taille des
fichiers, de plafond.

## Variables d'environnement de l'API

### Application et base de données

| Variable | Défaut | Rôle |
|---|---|---|
| `APP_KEY` | — | Clé de chiffrement. **À conserver** : elle protège les secrets de double authentification. |
| `APP_URL`, `WEB_URL` | — / `http://localhost:3000` | Adresse de l'API ; adresse du web, utilisée dans les liens des e-mails |
| `APP_ENV`, `APP_DEBUG` | `local`, `true` | `production` et `false` en production |
| `APP_LOCALE` | `fr` | Langue par défaut (`fr` ou `en`) |
| `DB_HOST`, `DB_PORT`, `DB_DATABASE`, `DB_USERNAME`, `DB_PASSWORD` | — | PostgreSQL. `DB_USERNAME` doit être un rôle **non super-utilisateur**. En production : `APP_DB_USER` / `APP_DB_PASSWORD` (application) et `POSTGRES_ADMIN_USER` / `POSTGRES_ADMIN_PASSWORD` (maintenance). |
| `TENANCY_RLS_ENABLED` | `true` | Active Row Level Security. Ne jamais désactiver en production. |
| `REDIS_HOST`, `REDIS_PASSWORD` | — | Cache, sessions et file d'attente |
| `QUEUE_CONNECTION`, `CACHE_STORE` | `redis` | |
| `TRUSTED_PROXIES` | réseaux privés | Relais autorisés à transmettre l'IP réelle (`X-Forwarded-For`) |

### Sécurité

| Variable | Défaut | Rôle |
|---|---|---|
| `SANCTUM_TOKEN_EXPIRATION` | `480` | Durée de validité d'une connexion, en minutes |
| `MFA_ENFORCE_PRIVILEGED` | `false` (`true` en production) | Double authentification obligatoire pour les comptes à privilèges |
| `MFA_ISSUER` | `COUSP Task` | Nom affiché dans l'application d'authentification |
| `INVITATION_EXPIRE_MINUTES` | `10080` | Validité du lien d'activation (7 jours) |
| `BCRYPT_ROUNDS` | `12` | Coût du hachage des mots de passe |

### Notifications

| Variable | Défaut | Rôle |
|---|---|---|
| `MAIL_NOTIFICATIONS` | `true` | Copie des notifications par e-mail |
| `MAIL_MAILER`, `MAIL_HOST`, `MAIL_PORT`, `MAIL_USERNAME`, `MAIL_PASSWORD`, `MAIL_FROM_ADDRESS` | — | Serveur SMTP (Mailpit sur `127.0.0.1:1025` en développement) |
| `TASK_DUE_SOON_HOURS` | `24` | Délai avant échéance pour le rappel « échéance proche » |
| `PUSH_NOTIFICATIONS` | `true` | Notifications push vers l'application mobile |
| `EXPO_ACCESS_TOKEN` | — | Jeton Expo (facultatif, recommandé) |
| `EXPO_PUSH_URL` | service Expo | Adresse du service push |

### Fichiers et antivirus

| Variable | Défaut | Rôle |
|---|---|---|
| `ATTACHMENTS_DISK` | `local` | Disque de stockage Laravel |
| `ATTACHMENTS_MAX_KB` | `20480` | Taille maximale d'un fichier (rester sous 25 600, limite de l'antivirus) |
| `ANTIVIRUS_ENABLED` | `false` (`true` en démo et en production) | Analyse ClamAV de chaque fichier |
| `ANTIVIRUS_HOST`, `ANTIVIRUS_PORT` | `clamav`, `3310` | Adresse du service clamd |
| `ANTIVIRUS_TIMEOUT` | `30` | Délai d'attente en secondes |
| `ANTIVIRUS_REQUIRED` | `true` | `true` : refuser les dépôts si l'antivirus ne répond pas ; `false` : accepter puis analyser plus tard |

### Tâches récurrentes

| Variable | Défaut | Rôle |
|---|---|---|
| `RECURRENCE_HORIZON_DAYS` | `0` | Nombre de jours d'avance pour créer les occurrences |

## Variables du web et du mobile

| Application | Variable | Rôle |
|---|---|---|
| Web (`apps/web`) | `API_URL` | Adresse de l'API vue depuis le serveur Next.js (ex. `http://api:8000/api/v1` dans Docker) |
| Mobile (`apps/mobile`) | `EXPO_PUBLIC_API_URL` ou `app.json` → `extra.apiUrl` | Adresse publique de l'API |

## Commandes planifiées

Lancées par le conteneur `scheduler` (`php artisan schedule:work`), définies dans `routes/console.php`.

| Commande | Fréquence | Rôle |
|---|---|---|
| `tasks:detect-deadlines` | 15 min | Échéances proches et retards : notifie le responsable, le chef de la structure et le créateur (et, selon le cas, le chef de la structure parente), une seule fois par tâche |
| `tasks:generate-recurring` | 1 h | Crée les tâches des séries récurrentes arrivées à leur date |
| `attachments:scan-pending` | 10 min | Analyse les fichiers restés « en attente » ; `--all` pour analyser aussi les anciens fichiers |

Le conteneur `queue` (`php artisan queue:work`) envoie les e-mails et notifications push.

## Commandes d'administration

| Commande | Usage |
|---|---|
| `php artisan cousp:create-institution CODE "Nom" --admin-email=… --admin-name=… [--timezone=Africa/Kinshasa] [--platform-admin]` | Crée une institution et son premier administrateur (installation initiale) |
| `php artisan antivirus:status` | Vérifie que ClamAV répond et détecte le fichier de test EICAR |
| `php artisan migrate --force` | Met à jour le schéma (lancé automatiquement par `api-entrypoint.sh` au démarrage) |
| `php artisan db:seed --class=RbacSeeder` | Recrée / met à jour les rôles et permissions système |
| `infrastructure/production/scripts/backup.sh` | Sauvegarde chiffrée de la base et des fichiers |
| `infrastructure/production/scripts/restore-test.sh` | Test de restauration d'une sauvegarde |

Détail de l'installation, du HTTPS et des sauvegardes :
[`../deploiement/guide-deploiement.md`](../deploiement/guide-deploiement.md).

## Tests

```bash
cd backend/api
php artisan test                    # PostgreSQL obligatoire, base cousp_task_test, rôle non super-utilisateur
CLAMAV_TEST_HOST=127.0.0.1 php artisan test --filter=ClamAvScannerTest   # avec un vrai ClamAV
```
