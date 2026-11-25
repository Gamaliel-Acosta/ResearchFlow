<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ProposalResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'title' => $this->title,
            'description' => $this->description,
            'category' => $this->category,
            'metadata' => $this->metadata,
            'status' => $this->status,
            'submitted_at' => $this->submitted_at?->toISOString(),
            'current_revision_id' => $this->current_revision_id,
            'researcher_id' => $this->researcher_id,
            'institution_id' => $this->institution_id,
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
            'owner' => $this->whenLoaded('researcher', fn () => [
                'id' => $this->researcher->id,
                'name' => $this->researcher->name,
                'email' => $this->researcher->email,
            ]),
            'current_revision' => $this->whenLoaded('currentRevision', fn () => [
                'id' => $this->currentRevision->id,
                'revision_number' => $this->currentRevision->revision_number,
                'status' => $this->currentRevision->status,
                'submitted_at' => $this->currentRevision->submitted_at?->toISOString(),
            ]),
        ];
    }
}
