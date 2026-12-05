<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class EvaluationRubric extends Model
{
    use HasUuids;

    protected $fillable = [
        'name',
        'description',
        'version',
        'maximum_score',
        'is_active',
    ];

    protected function casts(): array
    {
        return [
            'maximum_score' => 'decimal:2',
            'is_active' => 'boolean',
        ];
    }

    public function criteria(): HasMany
    {
        return $this->hasMany(EvaluationCriterion::class, 'rubric_id')
            ->orderBy('position');
    }

    public function evaluations(): HasMany
    {
        return $this->hasMany(Evaluation::class, 'rubric_id');
    }
}
