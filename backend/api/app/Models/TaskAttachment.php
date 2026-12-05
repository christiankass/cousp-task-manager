<?php

namespace App\Models;

use App\Models\Concerns\BelongsToInstitution;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class TaskAttachment extends Model
{
    /** Analysé par l'antivirus : aucun virus. */
    public const SCAN_CLEAN = 'clean';

    /** Accepté alors que l'antivirus ne répondait pas : sera analysé dès son retour. */
    public const SCAN_PENDING = 'pending';

    /** Analyse désactivée sur le serveur au moment du dépôt. */
    public const SCAN_SKIPPED = 'skipped';

    use BelongsToInstitution, HasUuids;

    protected $fillable = ['institution_id', 'task_id', 'uploaded_by', 'file_name', 'mime_type', 'file_size', 'storage_path', 'checksum', 'scan_status', 'scanned_at'];

    protected $casts = ['scanned_at' => 'datetime'];

    protected $hidden = ['storage_path'];

    public function task(): BelongsTo
    {
        return $this->belongsTo(Task::class);
    }

    public function uploader(): BelongsTo
    {
        return $this->belongsTo(User::class, 'uploaded_by');
    }
}
