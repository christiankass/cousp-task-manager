<?php

return [
    'system' => 'The system',
    'mail_greeting' => 'Hello :name,',
    'mail_action' => 'Open the task',
    'task_assigned' => ['title' => 'New task: :reference', 'message' => ':actor assigned you “:title”. Due: :due.'],
    'task_updated' => ['title' => 'Task updated: :reference', 'message' => ':actor updated “:title”. :changes'],
    'task_due_soon' => ['title' => 'Due soon: :reference', 'message' => '“:title” is due on :due.'],
    'task_overdue' => ['title' => 'Overdue task: :reference', 'message' => '“:title” passed its due date of :due.'],
    'task_submitted' => ['title' => 'To approve: :reference', 'message' => ':actor submitted “:title” for approval.'],
    'task_rejected' => ['title' => 'Corrections requested: :reference', 'message' => ':actor requested corrections on “:title”: :comments'],
    'task_validated' => ['title' => 'Task approved: :reference', 'message' => '“:title” has been approved.'],
    'task_commented' => ['title' => 'New comment: :reference', 'message' => ':actor commented on “:title”.'],
    'task_mentioned' => ['title' => 'You were mentioned: :reference', 'message' => ':actor mentioned you in a comment on “:title”.'],
    'task_critical' => ['title' => 'Critical task: :reference', 'message' => ':actor created the critical task “:title”. Due: :due.'],
    'preferences' => [
        'channels' => ['in_app' => 'In the app', 'email' => 'By email', 'push' => 'On the phone'],
        'types' => [
            'task_assigned' => ['label' => 'New task assigned', 'description' => 'When a task is assigned to you or you are added as a collaborator.'],
            'task_updated' => ['label' => 'Task updated', 'description' => 'When a task that concerns you changes (due date, description, transfer…).'],
            'task_due_soon' => ['label' => 'Due date approaching', 'description' => 'Reminder before one of your tasks is due.'],
            'task_overdue' => ['label' => 'Overdue task', 'description' => 'When a task has passed its due date.'],
            'task_submitted' => ['label' => 'Task to validate', 'description' => 'When a task is submitted to you for validation.'],
            'task_rejected' => ['label' => 'Corrections requested', 'description' => 'When your manager asks you to rework a task.'],
            'task_validated' => ['label' => 'Task validated', 'description' => 'When one of your tasks is validated.'],
            'task_commented' => ['label' => 'New comment', 'description' => 'When someone comments on a task that concerns you.'],
            'task_mentioned' => ['label' => 'Mention in a comment', 'description' => 'Someone mentioned you with @ in a comment on a task.'],
            'task_critical' => ['label' => 'Critical task', 'description' => 'Urgent task: it is always shown in the app.'],
        ],
    ],
];
