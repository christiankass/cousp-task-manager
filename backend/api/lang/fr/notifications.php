<?php

return [
    'system' => 'Le système',
    'mail_greeting' => 'Bonjour :name,',
    'mail_action' => 'Ouvrir la tâche',
    'task_assigned' => ['title' => 'Nouvelle tâche : :reference', 'message' => ':actor vous a confié « :title ». Échéance : :due.'],
    'task_updated' => ['title' => 'Tâche modifiée : :reference', 'message' => ':actor a modifié « :title ». :changes'],
    'task_due_soon' => ['title' => 'Échéance proche : :reference', 'message' => '« :title » arrive à échéance le :due.'],
    'task_overdue' => ['title' => 'Tâche en retard : :reference', 'message' => '« :title » a dépassé son échéance du :due.'],
    'task_submitted' => ['title' => 'À valider : :reference', 'message' => ':actor a soumis « :title » pour validation.'],
    'task_rejected' => ['title' => 'Corrections demandées : :reference', 'message' => ':actor a demandé des corrections sur « :title » : :comments'],
    'task_validated' => ['title' => 'Tâche validée : :reference', 'message' => '« :title » a été validée.'],
    'task_commented' => ['title' => 'Nouveau commentaire : :reference', 'message' => ':actor a commenté « :title ».'],
    'task_mentioned' => ['title' => 'Vous êtes mentionné : :reference', 'message' => ':actor vous a mentionné dans un commentaire sur « :title ».'],
    'task_critical' => ['title' => 'Tâche critique : :reference', 'message' => ':actor a créé la tâche critique « :title ». Échéance : :due.'],
    'preferences' => [
        'channels' => ['in_app' => 'Dans l\'application', 'email' => 'Par e-mail', 'push' => 'Sur le téléphone'],
        'types' => [
            'task_assigned' => ['label' => 'Nouvelle tâche confiée', 'description' => 'Quand on vous confie une tâche ou qu\'on vous ajoute comme collaborateur.'],
            'task_updated' => ['label' => 'Tâche modifiée', 'description' => 'Quand une tâche qui vous concerne change (échéance, description, transfert…).'],
            'task_due_soon' => ['label' => 'Échéance proche', 'description' => 'Rappel avant la date limite d\'une de vos tâches.'],
            'task_overdue' => ['label' => 'Tâche en retard', 'description' => 'Quand une tâche a dépassé sa date limite.'],
            'task_submitted' => ['label' => 'Tâche à valider', 'description' => 'Quand une tâche vous est soumise pour validation.'],
            'task_rejected' => ['label' => 'Corrections demandées', 'description' => 'Quand votre responsable vous demande de reprendre une tâche.'],
            'task_validated' => ['label' => 'Tâche validée', 'description' => 'Quand une de vos tâches est validée.'],
            'task_commented' => ['label' => 'Nouveau commentaire', 'description' => 'Quand quelqu\'un commente une tâche qui vous concerne.'],
            'task_mentioned' => ['label' => 'Mention dans un commentaire', 'description' => 'Quelqu\'un vous a mentionné avec @ dans un commentaire sur une tâche.'],
            'task_critical' => ['label' => 'Tâche critique', 'description' => 'Tâche urgente : elle reste toujours affichée dans l\'application.'],
        ],
    ],
];
