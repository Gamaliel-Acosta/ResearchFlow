<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class EvaluationCriterion extends Model
{
    use HasUuids;

    protected $fillable = [
        'rubric_id',
        'name',
        'description',
        'weight',
        'position',
        'descriptors',
    ];

    protected function casts(): array
    {
        return [
            'weight' => 'decimal:2',
            'position' => 'integer',
            'descriptors' => 'array',
        ];
    }

    public function rubric(): BelongsTo
    {
        return $this->belongsTo(EvaluationRubric::class, 'rubric_id');
    }

    public function responses(): HasMany
    {
        return $this->hasMany(EvaluationResponse::class, 'criterion_id');
    }
}
