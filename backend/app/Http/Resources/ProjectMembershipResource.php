<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ProjectMembershipResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'project_id' => $this->project_id,
            'user_id' => $this->user_id,
            'name' => $this->user?->name,
            'email' => $this->user?->email,
            'roles' => $this->whenLoaded('user', fn () => $this->user->roles->pluck('code')->values()),
            'status' => $this->status,
            'added_by' => $this->added_by,
            'added_by_name' => $this->addedBy?->name,
            'joined_at' => $this->joined_at?->toISOString(),
            'revoked_by' => $this->revoked_by,
            'revoked_by_name' => $this->revokedBy?->name,
            'revoked_at' => $this->revoked_at?->toISOString(),
        ];
    }
}
