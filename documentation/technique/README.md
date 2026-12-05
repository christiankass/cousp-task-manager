# Documentation technique — serveur et API

Cette documentation décrit le fonctionnement interne de COUSP Task Manager pour les équipes
techniques (développeurs, administrateurs système, auditeurs de sécurité). Les guides
d'utilisation par profil sont dans la documentation utilisateur ; l'installation sur un
serveur est décrite dans [`../deploiement/guide-deploiement.md`](../deploiement/guide-deploiement.md).

| Document | Contenu |
|---|---|
| [architecture.md](architecture.md) | Composants, flux d'une requête, tâches de fond, organisation du code |
| [api.md](api.md) | Conventions (authentification, format des réponses, erreurs) et liste complète des points d'entrée |
| [modele-de-donnees.md](modele-de-donnees.md) | Tables, relations, valeurs possibles des statuts et types |
| [securite-et-isolation.md](securite-et-isolation.md) | Isolation multi-institution (RLS PostgreSQL), rôles et permissions, validation hiérarchique, double authentification, antivirus, audit |
| [configuration.md](configuration.md) | Variables d'environnement, commandes planifiées, commandes d'administration |

Référence fonctionnelle : [`../cahier-des-charges/cahier-des-charges-v2.txt`](../cahier-des-charges/cahier-des-charges-v2.txt)
(les « § » cités dans le code renvoient à ce document).

État décrit : branche `main` au 5 décembre 2026 (lots 0 à 4 et PR #6 à #12).
