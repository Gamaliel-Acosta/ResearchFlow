<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class EvaluationAssignmentResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $revisionIsVisible = $this->relationLoaded('revision')
            && $this->revision
            && $this->status !== 'cancelled'
            && $this->revision->proposal->current_revision_id
                === $this->proposal_revision_id;

        return [
            'id' => $this->id,
            'proposal_id' => $this->revision?->proposal_id,
            'revision_id' => $this->proposal_revision_id,
            'revision_number' => $this->revision?->revision_number,
            'status' => $this->status,
            'evaluator_id' => $this->evaluator_id,
            'evaluator_name' => $this->whenLoaded('evaluator', fn () => $this->evaluator->name),
            'assigned_at' => $this->assigned_at?->toISOString(),
            'completed_at' => $this->completed_at?->toISOString(),
            'cancelled_at' => $this->cancelled_at?->toISOString(),
            'cancellation_reason' => $this->cancellation_reason,
            'proposal' => $this->when($revisionIsVisible, fn () => [
                'id' => $this->revision->proposal->id,
                'institution_id' => $this->revision->proposal->institution_id,
                'owner' => $this->when(
                    $this->revision->proposal->relationLoaded('researcher'),
                    fn () => [
                        'id' => $this->revision->proposal->researcher->id,
                        'name' => $this->revision->proposal->researcher->name,
                        'email' => $this->revision->proposal->researcher->email,
                    ]
                ),
            ]),
            'revision' => $this->when($revisionIsVisible, fn () => [
                'id' => $this->revision->id,
                'revision_number' => $this->revision->revision_number,
                'title' => $this->revision->title,
                'description' => $this->revision->description,
                'category' => $this->revision->category,
                'metadata' => $this->revision->metadata,
                'status' => $this->revision->status,
                'submitted_at' => $this->revision->submitted_at?->toISOString(),
            ]),
        ];
    }
}
