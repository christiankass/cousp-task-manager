# COUSP Task Manager

Plateforme institutionnelle de planification, d'attribution, d'exécution et de suivi des tâches
du COUSP, ouverte à d'autres institutions (INSP…). Cahier des charges et dossier de conception :
[`documentation/cahier-des-charges`](documentation/cahier-des-charges).

## Organisation du dépôt

```
apps/web/          Application web (Next.js)
apps/mobile/       Application mobile (Expo)
backend/api/       API REST (Laravel 13, PostgreSQL, Sanctum)
packages/          Code partagé web/mobile — à venir
infrastructure/    Docker, Nginx, scripts de production (sauvegardes)
documentation/     Cahier des charges, documentation technique, déploiement, démonstration
```

## Avancement

Tous les lots prévus sont terminés et intégrés à la branche principale.

| Lot | Contenu | État |
|-----|---------|------|
| 0 | Socle : institutions, structures, utilisateurs, rôles, connexion, isolation, audit, FR/EN | ✅ |
| 1 | Tâches, validation hiérarchique, retards, notifications, tableau de bord | ✅ |
| 2 | Application mobile (Expo) : mes tâches, validation, photos, notifications push | ✅ |
| 3 | Réunions et recommandations converties en tâches, urgences sanitaires (actions, sitreps, clôture), missions de terrain | ✅ |
| 4 | Rapports PDF/Excel, calendrier, Kanban, tâches récurrentes, connexion en deux étapes, mise en production | ✅ |

Compléments intégrés depuis :

| PR | Contenu | État |
|----|---------|------|
| #6 | Démonstration locale avec Docker (double-clic sous Windows) — [guide](documentation/demo-locale.md) | ✅ |
| #7 | Mobile : créer et attribuer des tâches, missions, rapport de mission avec position | ✅ |
| #8 | Mot de passe oublié et invitation des nouveaux utilisateurs (lien d'activation par e-mail) | ✅ |
| #9 | Menus Documents (espace documentaire), Audit et sécurité (journal, connexions, synthèse), Paramètres de l'institution | ✅ |
| #10 | Web : actions de la fiche tâche (documents, modifier, reporter l'échéance, collaborateurs, déléguer, transférer, sous-tâches) | ✅ |
| #11 | Web : position jointe au rapport de mission | ✅ |
| #12 | Analyse antivirus (ClamAV) des documents déposés | ✅ |
| #13 | Mise à jour de cette page et documentation technique du serveur | ✅ |
| #14 | Calendrier : vues jour, semaine, mois, trimestre et année | ✅ |
| #15 | Listes de contrôle dans les tâches (obligatoires avant soumission) et mentions « @ » dans les commentaires | ✅ |
| #16 | Préférences de notifications : chacun choisit quoi recevoir et par quel canal (application, e-mail, téléphone) | ✅ |

Hors première version : mode hors ligne, SMS/WhatsApp, cartographie, intelligence artificielle.

## Documentation

| Document | Pour qui |
|---|---|
| [Documentation technique du serveur et de l'API](documentation/technique/README.md) : architecture, points d'entrée, modèle de données, isolation des institutions, configuration | Développeurs, administrateurs système, auditeurs |
| [Guide de mise en production](documentation/deploiement/guide-deploiement.md) | Administrateurs système |
| [Démonstration locale](documentation/demo-locale.md) | Toute personne voulant essayer l'application sur un PC Windows |
| [Cahier des charges](documentation/cahier-des-charges) | Référence fonctionnelle |

## Démarrage en local

Prérequis : PHP 8.3+, Composer, Node 20+, PostgreSQL 16 (ou Docker).

```bash
# Base de données et services (PostgreSQL, Redis, Mailpit)
docker compose up -d postgres redis mailpit

# API
cd backend/api
cp .env.example .env
composer install
php artisan key:generate
php artisan migrate --seed        # crée les rôles et des données de démonstration
php artisan serve --port=8000

# Web (autre terminal)
cd apps/web
cp .env.example .env.local
npm install
npm run dev                       # http://localhost:3000
```

Comptes de démonstration (mot de passe `Cousp@2026!`) :

| Compte | Profil |
|--------|--------|
| admin@cousp.local | Administrateur institutionnel COUSP |
| coordonnateur@cousp.local | Coordonnateur général |
| directeur.surv@cousp.local | Responsable de direction (Surveillance) |
| chef.data@cousp.local | Chef de service (Analyse des données) |
| agent@cousp.local | Agent |
| validateur@cousp.local | Validateur |
| observateur@cousp.local | Observateur |
| admin@insp.local, agent@insp.local | Comptes INSP (pour vérifier l'isolation) |
| superadmin@cousp-task.local | Super administrateur de plateforme |

## Tâches planifiées

| Commande | Fréquence | Rôle |
|---|---|---|
| `tasks:detect-deadlines` | toutes les 15 min | Repère les retards et les échéances proches, prévient les personnes concernées |
| `tasks:generate-recurring` | toutes les heures | Crée les tâches des séries récurrentes arrivées à leur date |
| `attachments:scan-pending` | toutes les 10 min | Analyse les documents acceptés pendant une panne de l'antivirus |

```bash
php artisan schedule:work            # en développement : lance les commandes à leur rythme
php artisan tasks:generate-recurring # exécution manuelle
```

Les e-mails partent par la file d'attente (`php artisan queue:work`). En développement,
Mailpit les affiche sur http://localhost:8025 ; mettez `MAIL_NOTIFICATIONS=false` pour les couper.

## Tests

```bash
cd backend/api
php artisan test
```

Les tests utilisent PostgreSQL (base `cousp_task_test`) pour vérifier aussi l'isolation
par Row Level Security.

## Mise en production

Tout est décrit, pas à pas et en français, dans
[`documentation/deploiement/guide-deploiement.md`](documentation/deploiement/guide-deploiement.md) :
serveur Docker (`docker-compose.prod.yml`), HTTPS, premier administrateur
(`php artisan cousp:create-institution`), sauvegardes chiffrées quotidiennes et test de restauration.

## Principes de sécurité du socle

- **Isolation des institutions** sur trois niveaux : le jeton de connexion est lié à une
  institution ; chaque modèle filtre sur `institution_id` ; PostgreSQL Row Level Security
  bloque toute lecture ou écriture hors de l'institution active, même en SQL brut.
  L'utilisateur PostgreSQL de l'application **ne doit pas être super-utilisateur**.
- **RBAC** : rôles système (§5) attribuables à l'institution entière ou à une structure ;
  un rôle sur une direction couvre ses sous-structures.
- Verrouillage après 5 échecs de connexion (15 min), historique des connexions,
  politique de mots de passe robustes, jetons expirant après 8 h, cookie httpOnly côté web.
- Journal d'audit en ajout seul, protégé par un déclencheur PostgreSQL.
- Connexion en deux étapes (codes TOTP et codes de secours), exigible pour les comptes à
  privilèges avec `MFA_ENFORCE_PRIVILEGED=true` ou dans les paramètres de l'institution.
- Mot de passe oublié et activation des comptes invités par lien e-mail à durée limitée.
- Analyse antivirus (ClamAV) de chaque document déposé ; un fichier infecté est refusé et journalisé.

Détails : [`documentation/technique/securite-et-isolation.md`](documentation/technique/securite-et-isolation.md).
