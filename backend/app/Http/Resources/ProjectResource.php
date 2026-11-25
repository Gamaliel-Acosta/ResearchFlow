<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\Gate;

class ProjectResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'code' => $this->code,
            'proposal_id' => $this->proposal_id,
            'source_revision_id' => $this->source_revision_id,
            'institution_id' => $this->institution_id,
            'title' => $this->title,
            'description' => $this->description,
            'status' => $this->status,
            'activated_by' => $this->activated_by,
            'activated_at' => $this->activated_at?->toISOString(),
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
            'permissions' => [
                'manage' => Gate::allows('manage', $this->resource),
            ],
            'principal_investigator' => $this->whenLoaded('proposal', fn () => [
                'id' => $this->proposal->researcher?->id,
                'name' => $this->proposal->researcher?->name,
                'email' => $this->proposal->researcher?->email,
            ]),
            'source_revision' => $this->whenLoaded('sourceRevision', fn () => [
                'id' => $this->sourceRevision->id,
                'revision_number' => $this->sourceRevision->revision_number,
                'submitted_at' => $this->sourceRevision->submitted_at?->toISOString(),
            ]),
            'institution' => $this->whenLoaded('institution', fn () => [
                'id' => $this->institution->id,
                'name' => $this->institution->name,
                'code' => $this->institution->code,
            ]),
        ];
    }
}
