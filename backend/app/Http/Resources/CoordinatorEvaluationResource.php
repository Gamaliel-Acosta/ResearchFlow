<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;

class CoordinatorEvaluationResource extends EvaluationResource
{
    public function toArray(Request $request): array
    {
        return [
            ...parent::toArray($request),
            'evaluator_id' => $this->assignment?->evaluator_id,
        ];
    }
}
