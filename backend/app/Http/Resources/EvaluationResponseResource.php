<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class EvaluationResponseResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'criterion_id' => $this->criterion_id,
            'criterion' => $this->whenLoaded('criterion', fn () => [
                'name' => $this->criterion->name,
                'weight' => $this->criterion->weight,
                'position' => $this->criterion->position,
            ]),
            'score' => $this->score,
            'observations' => $this->observations,
        ];
    }
}
