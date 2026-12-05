<?php

return [
    // Adresse de l'application web, utilisée dans les liens des e-mails.
    'web_url' => env('WEB_URL', 'http://localhost:3000'),

    // Envoi d'une copie des notifications par e-mail.
    'mail_notifications' => env('MAIL_NOTIFICATIONS', true),

    // Délai, en heures, avant l'échéance pour le rappel « échéance proche ».
    'due_soon_hours' => env('TASK_DUE_SOON_HOURS', 24),

    // Notifications push vers l'application mobile (service Expo).
    'push_notifications' => env('PUSH_NOTIFICATIONS', true),
    'expo_push_url' => env('EXPO_PUSH_URL', 'https://exp.host/--/api/v2/push/send'),
    'expo_access_token' => env('EXPO_ACCESS_TOKEN'),

    'attachments' => [
        'disk' => env('ATTACHMENTS_DISK', 'local'),
        'max_kb' => env('ATTACHMENTS_MAX_KB', 20480),
        'mimes' => ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'csv', 'txt', 'jpg', 'jpeg', 'png', 'zip'],
    ],
    /*
    | Analyse antivirus des fichiers déposés, par le service ClamAV (voir docker-compose.*.yml).
    | ANTIVIRUS_REQUIRED=true : si l'antivirus ne répond pas, le dépôt est refusé (« réessayez plus tard »).
    | ANTIVIRUS_REQUIRED=false : le fichier est accepté, marqué « en attente d'analyse », puis analysé
    | automatiquement dès que l'antivirus répond (commande attachments:scan-pending, toutes les 10 minutes).
    */
    'antivirus' => [
        'enabled' => env('ANTIVIRUS_ENABLED', false),
        'host' => env('ANTIVIRUS_HOST', 'clamav'),
        'port' => env('ANTIVIRUS_PORT', 3310),
        'timeout' => env('ANTIVIRUS_TIMEOUT', 30),
        'required' => env('ANTIVIRUS_REQUIRED', true),
    ],

    /*
    | Double authentification (application TOTP : Google Authenticator, Microsoft Authenticator…).
    | Les comptes ayant l'une de ces permissions sont invités à l'activer ; avec
    | MFA_ENFORCE_PRIVILEGED=true ils ne peuvent plus rien faire d'autre tant qu'elle n'est pas active.
    */
    'mfa_issuer' => env('MFA_ISSUER', 'COUSP Task'),
    'mfa_enforce_privileged' => env('MFA_ENFORCE_PRIVILEGED', false),
    'mfa_privileged_permissions' => ['users.manage', 'roles.assign', 'settings.manage', 'workflow.manage'],

    /* Tâches récurrentes : nombre de jours d'avance avec lesquels les occurrences sont créées. */
    'recurrence_horizon_days' => env('RECURRENCE_HORIZON_DAYS', 0),
];
