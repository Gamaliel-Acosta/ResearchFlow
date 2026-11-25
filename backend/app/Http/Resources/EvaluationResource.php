<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class EvaluationResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'assignment_id' => $this->assignment_id,
            'status' => $this->status,
            'calculated_score' => $this->calculated_score,
            'suggested_verdict' => $this->suggested_verdict,
            'verdict' => $this->verdict,
            'verdict_justification' => $this->verdict_justification,
            'general_comments' => $this->general_comments,
            'submitted_at' => $this->submitted_at?->toISOString(),
            'rubric' => $this->whenLoaded('rubric', fn () => [
                'id' => $this->rubric->id,
                'name' => $this->rubric->name,
                'version' => $this->rubric->version,
                'maximum_score' => $this->rubric->maximum_score,
            ]),
            'responses' => EvaluationResponseResource::collection(
                $this->whenLoaded('responses')
            ),
        ];
    }
}
