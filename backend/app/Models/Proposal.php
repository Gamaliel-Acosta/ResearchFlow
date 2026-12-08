<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

class Proposal extends Model
{
    use HasFactory, HasUuids;

    public const STATUS_DRAFT = 'draft';

    public const STATUS_SUBMITTED = 'submitted';

    protected $fillable = [
        'researcher_id',
        'institution_id',
        'current_revision_id',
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

    public function researcher(): BelongsTo
    {
        return $this->belongsTo(User::class, 'researcher_id');
    }

    public function institution(): BelongsTo
    {
        return $this->belongsTo(Institution::class);
    }

    public function revisions(): HasMany
    {
        return $this->hasMany(ProposalRevision::class)
            ->orderByDesc('revision_number');
    }

    public function documents(): HasMany
    {
        return $this->hasMany(ProposalDocument::class);
    }

    public function currentRevision(): BelongsTo
    {
        return $this->belongsTo(ProposalRevision::class, 'current_revision_id');
    }

    public function coordinatorDecisions(): HasMany
    {
        return $this->hasMany(CoordinatorDecision::class);
    }

    public function project(): HasOne
    {
        return $this->hasOne(Project::class);
    }

    public function isDraft(): bool
    {
        return $this->status === self::STATUS_DRAFT;
    }

    public function scopeVisibleToEvaluator(Builder $query, User $user): Builder
    {
        return $query->whereNotNull('current_revision_id')
            ->whereHas('currentRevision.evaluators', function (Builder $query) use ($user) {
                $query->whereKey($user->id);
            });
    }
}
