<?php

namespace App\Models;

use App\Models\Concerns\BelongsToInstitution;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Élément à cocher d'une liste de contrôle (C6). */
class TaskChecklistItem extends Model
{
    use BelongsToInstitution, HasUuids;

    protected $fillable = ['institution_id', 'checklist_id', 'title', 'is_completed', 'completed_by', 'completed_at', 'position'];

    protected function casts(): array
    {
        return ['is_completed' => 'boolean', 'completed_at' => 'datetime', 'position' => 'integer'];
    }

    public function checklist(): BelongsTo
    {
        return $this->belongsTo(TaskChecklist::class, 'checklist_id');
    }

    public function completer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'completed_by');
    }
}
