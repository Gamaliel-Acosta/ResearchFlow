<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class EvaluationRubricResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'description' => $this->description,
            'version' => $this->version,
            'maximum_score' => $this->maximum_score,
            'criteria' => EvaluationCriterionResource::collection(
                $this->whenLoaded('criteria')
            ),
        ];
    }
}
