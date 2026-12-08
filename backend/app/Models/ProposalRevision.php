<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;

class ProposalRevision extends Model
{
    use HasFactory, HasUuids;

    public const STATUS_DRAFT = 'draft';

    public const STATUS_SUBMITTED = 'submitted';

    protected $fillable = [
        'proposal_id',
        'parent_revision_id',
        'revision_number',
        'title',
        'description',
        'category',
        'metadata',
        'status',
        'submitted_at',
    ];

    protected function casts(): array
    {
        return [
            'metadata' => 'array',
            'submitted_at' => 'datetime',
        ];
    }

    public function proposal(): BelongsTo
    {
        return $this->belongsTo(Proposal::class);
    }

    public function parentRevision(): BelongsTo
    {
        return $this->belongsTo(self::class, 'parent_revision_id');
    }

    public function evaluators(): BelongsToMany
    {
        return $this->belongsToMany(
            User::class,
            'proposal_revision_evaluators',
            'proposal_revision_id',
            'evaluator_id'
        )->withPivot([
            'id',
            'status',
            'assigned_by',
            'assigned_at',
            'completed_at',
            'cancelled_by',
            'cancelled_at',
        ])->wherePivotIn('status', ['assigned', 'completed']);
    }

    public function assignments(): HasMany
    {
        return $this->hasMany(
            ProposalRevisionEvaluator::class,
            'proposal_revision_id'
        );
    }

    public function documents(): HasMany
    {
        return $this->hasMany(ProposalDocument::class);
    }

    public function coordinatorDecisions(): HasMany
    {
        return $this->hasMany(CoordinatorDecision::class, 'revision_id');
    }

    public function isSubmitted(): bool
    {
        return $this->status === self::STATUS_SUBMITTED;
    }
}
