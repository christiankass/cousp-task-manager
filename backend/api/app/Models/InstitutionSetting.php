<?php

namespace App\Models;

use App\Models\Concerns\BelongsToInstitution;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Paramètres d'une institution (une seule ligne par institution). */
class InstitutionSetting extends Model
{
    use BelongsToInstitution, HasUuids;

    protected $fillable = ['institution_id', 'values', 'updated_by'];

    protected function casts(): array
    {
        return ['values' => 'array'];
    }

    public function editor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'updated_by');
    }
}
