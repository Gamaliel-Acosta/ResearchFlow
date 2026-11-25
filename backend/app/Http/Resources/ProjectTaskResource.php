<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\Gate;

class ProjectTaskResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $visibleEvidence = $this->relationLoaded('evidences')
            ? $this->evidences->filter(fn ($evidence) => Gate::allows('view', $evidence))
            : collect();

        return [
            'id' => $this->id,
            'project_id' => $this->project_id,
            'milestone_id' => $this->milestone_id,
            'title' => $this->title,
            'description' => $this->description,
            'assigned_to' => $this->assigned_to,
            'assignee' => $this->whenLoaded('assignee', fn () => [
                'id' => $this->assignee->id,
                'name' => $this->assignee->name,
                'email' => $this->assignee->email,
            ]),
            'priority' => $this->priority,
            'status' => $this->status,
            'due_date' => $this->due_date?->toDateString(),
            'evidences' => $visibleEvidence
                ->map(fn ($evidence) => (new ProjectEvidenceResource($evidence))->toArray($request))
                ->values(),
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
        ];
    }
}
