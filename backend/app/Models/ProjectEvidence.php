<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ProjectEvidence extends Model
{
    use HasUuids;

    protected $table = 'project_evidences';

    public const CLASSIFICATIONS = ['public', 'internal', 'confidential'];

    protected $fillable = [
        'project_id',
        'task_id',
        'uploaded_by',
        'classification',
        'disk',
        'storage_path',
        'original_name',
        'mime_type',
        'size',
        'sha256',
        'description',
        'uploaded_at',
    ];

    protected function casts(): array
    {
        return ['size' => 'integer', 'uploaded_at' => 'datetime'];
    }

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    public function task(): BelongsTo
    {
        return $this->belongsTo(ProjectTask::class, 'task_id');
    }

    public function uploader(): BelongsTo
    {
        return $this->belongsTo(User::class, 'uploaded_by');
    }
}
