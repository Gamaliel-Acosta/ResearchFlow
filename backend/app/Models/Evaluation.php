<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Evaluation extends Model
{
    use HasUuids;

    public const STATUS_DRAFT = 'draft';

    public const STATUS_SUBMITTED = 'submitted';

    public const VERDICTS = [
        'favorable',
        'requires_changes',
        'unfavorable',
    ];

    protected $fillable = [
        'assignment_id',
        'rubric_id',
        'status',
        'calculated_score',
        'suggested_verdict',
        'verdict',
        'verdict_justification',
        'general_comments',
        'submitted_at',
    ];

    protected function casts(): array
    {
        return [
            'calculated_score' => 'decimal:2',
            'submitted_at' => 'datetime',
        ];
    }

    public function assignment(): BelongsTo
    {
        return $this->belongsTo(ProposalRevisionEvaluator::class, 'assignment_id');
    }

    public function rubric(): BelongsTo
    {
        return $this->belongsTo(EvaluationRubric::class, 'rubric_id');
    }

    public function responses(): HasMany
    {
        return $this->hasMany(EvaluationResponse::class);
    }

    public function isSubmitted(): bool
    {
        return $this->status === self::STATUS_SUBMITTED;
    }
}
