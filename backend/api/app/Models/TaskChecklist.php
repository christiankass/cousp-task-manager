<?php

namespace App\Models;

use App\Models\Concerns\BelongsToInstitution;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** Liste de contrôle d'une tâche (C5). */
class TaskChecklist extends Model
{
    use BelongsToInstitution, HasUuids;

    protected $fillable = ['institution_id', 'task_id', 'title', 'is_required', 'position', 'created_by'];

    protected function casts(): array
    {
        return ['is_required' => 'boolean', 'position' => 'integer'];
    }

    public function task(): BelongsTo
    {
        return $this->belongsTo(Task::class);
    }

    public function items(): HasMany
    {
        return $this->hasMany(TaskChecklistItem::class, 'checklist_id')->orderBy('position')->orderBy('created_at');
    }

    public function isComplete(): bool
    {
        return $this->items->every(fn (TaskChecklistItem $i) => $i->is_completed);
    }
}
