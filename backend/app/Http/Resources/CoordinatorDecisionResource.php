<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class CoordinatorDecisionResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'proposal_id' => $this->proposal_id,
            'revision_id' => $this->revision_id,
            'coordinator_id' => $this->coordinator_id,
            'decision_number' => $this->decision_number,
            'decision' => $this->decision,
            'observations' => $this->observations,
            'decided_at' => $this->decided_at?->toISOString(),
        ];
    }
}
