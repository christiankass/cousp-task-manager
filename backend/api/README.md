# API COUSP Task Manager (Laravel)

Voir le [README principal](../../README.md) pour l'installation en développement.

La documentation technique complète est dans [`documentation/technique`](../../documentation/technique/README.md) :

- [liste des points d'entrée, format des réponses et codes d'erreur](../../documentation/technique/api.md) ;
- [architecture et organisation du code](../../documentation/technique/architecture.md) ;
- [modèle de données](../../documentation/technique/modele-de-donnees.md) ;
- [isolation des institutions (RLS), rôles et permissions, sécurité](../../documentation/technique/securite-et-isolation.md) ;
- [variables d'environnement et commandes](../../documentation/technique/configuration.md).

Code clé : `app/Support/Tenancy/TenantContext.php`, `app/Models/Concerns/BelongsToInstitution.php`,
`app/Services/Tasks/TaskAccess.php`, `app/Services/Tasks/ApprovalService.php`,
`database/migrations/*_enable_row_level_security*.php`, `database/seeders/RbacSeeder.php`.
