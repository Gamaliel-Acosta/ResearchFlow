<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ProjectMilestoneResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $taskCount = $this->tasks_count ?? $this->tasks()->count();
        $completedCount = $this->completed_tasks_count
            ?? $this->tasks()->where('status', 'completed')->count();
        $progress = $taskCount === 0 ? 0 : (int) round($completedCount / $taskCount * 100);
        $status = $taskCount > 0 && $completedCount === $taskCount
            ? 'completed'
            : ($this->target_date && $this->target_date->lt(today()) && $progress < 100
                ? 'overdue'
                : ($progress > 0 ? 'in_progress' : 'pending'));

        return [
            'id' => $this->id,
            'project_id' => $this->project_id,
            'title' => $this->title,
            'description' => $this->description,
            'target_date' => $this->target_date?->toDateString(),
            'status' => $status,
            'progress_percent' => $progress,
            'task_count' => $taskCount,
            'completed_task_count' => $completedCount,
            'created_by' => $this->created_by,
        ];
    }
}
