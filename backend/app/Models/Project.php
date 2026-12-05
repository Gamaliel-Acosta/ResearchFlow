<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Project extends Model
{
    use HasUuids;

    public const STATUS_ACTIVE = 'active';

    public const STATUS_SUSPENDED = 'suspended';

    public const STATUS_COMPLETED = 'completed';

    protected $fillable = [
        'proposal_id',
        'source_revision_id',
        'institution_id',
        'activated_by',
        'title',
        'description',
        'status',
        'activated_at',
    ];

    protected function casts(): array
    {
        return ['activated_at' => 'datetime'];
    }

    protected static function booted(): void
    {
        static::creating(function (Project $project) {
            $project->code ??= 'PRJ-'.strtoupper(str_replace('-', '', $project->proposal_id));
        });
    }

    public function proposal(): BelongsTo
    {
        return $this->belongsTo(Proposal::class);
    }

    public function sourceRevision(): BelongsTo
    {
        return $this->belongsTo(ProposalRevision::class, 'source_revision_id');
    }

    public function institution(): BelongsTo
    {
        return $this->belongsTo(Institution::class);
    }

    public function activatedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'activated_by');
    }

    public function memberships(): HasMany
    {
        return $this->hasMany(ProjectMembership::class);
    }

    public function milestones(): HasMany
    {
        return $this->hasMany(ProjectMilestone::class);
    }

    public function tasks(): HasMany
    {
        return $this->hasMany(ProjectTask::class);
    }

    public function evidences(): HasMany
    {
        return $this->hasMany(ProjectEvidence::class);
    }
}
