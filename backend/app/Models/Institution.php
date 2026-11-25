<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Institution extends Model
{
    use HasUuids;

    protected $fillable = [
        'name',
        'code',
        'is_active',
    ];

    protected function casts(): array
    {
        return [
            'is_active' => 'boolean',
        ];
    }

    public function coordinators(): BelongsToMany
    {
        return $this->belongsToMany(
            User::class,
            'coordinator_institutions',
            'institution_id',
            'coordinator_id'
        )->withPivot([
            'id',
            'assigned_by',
            'assigned_at',
            'revoked_by',
            'revoked_at',
        ])->wherePivotNull('revoked_at');
    }

    public function coordinatorAssignments(): HasMany
    {
        return $this->hasMany(CoordinatorInstitution::class);
    }

    public function proposals(): HasMany
    {
        return $this->hasMany(Proposal::class);
    }

    public function projects(): HasMany
    {
        return $this->hasMany(Project::class);
    }
}
