<?php

use Illuminate\Support\Facades\Schedule;

Schedule::command('tasks:detect-deadlines')->everyFifteenMinutes()->withoutOverlapping();
Schedule::command('tasks:generate-recurring')->hourly()->withoutOverlapping();
// Analyse les documents acceptés pendant une indisponibilité de l'antivirus.
Schedule::command('attachments:scan-pending')->everyTenMinutes()->withoutOverlapping();
