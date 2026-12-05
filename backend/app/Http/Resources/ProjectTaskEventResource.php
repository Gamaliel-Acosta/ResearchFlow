<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ProjectTaskEventResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'task_id' => $this->task_id,
            'actor_id' => $this->actor_id,
            'actor_name' => $this->actor?->name,
            'action' => $this->action,
            'changes' => $this->changes,
            'created_at' => $this->created_at?->toISOString(),
        ];
    }
}
