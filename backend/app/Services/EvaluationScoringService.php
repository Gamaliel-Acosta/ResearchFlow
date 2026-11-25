<?php

namespace App\Services;

use App\Models\EvaluationRubric;
use Illuminate\Validation\ValidationException;

class EvaluationScoringService
{
    public function calculate(EvaluationRubric $rubric, array $responses): array
    {
        $criteria = $rubric->criteria()->get();
        $expectedIds = $criteria->pluck('id')->all();
        $responseByCriterion = collect($responses)->keyBy('criterion_id');

        if (
            $criteria->count() !== 6
            || (int) round((float) $criteria->sum('weight')) !== 100
            || $responseByCriterion->count() !== 6
            || array_diff($expectedIds, $responseByCriterion->keys()->all()) !== []
        ) {
            throw ValidationException::withMessages([
                'responses' => 'La evaluación debe incluir una respuesta para cada criterio vigente.',
            ]);
        }

        $weightedNumerator = 0;
        foreach ($criteria as $criterion) {
            $response = $responseByCriterion->get($criterion->id);
            $score = (int) $response['score'];

            if ($score < 0 || $score > 4) {
                throw ValidationException::withMessages([
                    'responses' => 'Cada puntuación debe estar entre 0 y 4.',
                ]);
            }

            if ($score <= 2 && trim((string) ($response['observations'] ?? '')) === '') {
                throw ValidationException::withMessages([
                    'responses' => 'Las puntuaciones de 0, 1 o 2 requieren observaciones.',
                ]);
            }

            $weightInHundredths = (int) round((float) $criterion->weight * 100);
            $weightedNumerator += $score * $weightInHundredths;
        }

        $score = round($weightedNumerator / 400, 2);

        return [
            'calculated_score' => number_format($score, 2, '.', ''),
            'suggested_verdict' => $score >= 85
                ? 'favorable'
                : ($score >= 70 ? 'requires_changes' : 'unfavorable'),
        ];
    }
}
