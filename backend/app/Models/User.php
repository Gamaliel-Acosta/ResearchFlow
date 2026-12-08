<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use InvalidArgumentException;

class User extends Authenticatable
{
    use HasFactory, HasUuids, Notifiable;

    /**
     * Attributes that can be mass assigned.
     */
    protected $fillable = [
        'name',
        'email',
        'password_hash',
        'active',
    ];

    /**
     * Attributes hidden when the model is serialized.
     */
    protected $hidden = [
        'password_hash',
    ];

    /**
     * Attribute casting.
     */
    protected function casts(): array
    {
        return [
            'active' => 'boolean',
            'session_version' => 'integer',
        ];
    }

    /**
     * Use password_hash as the authentication password column.
     */
    public function getAuthPasswordName(): string
    {
        return 'password_hash';
    }

    /**
     * User roles relationship.
     */
    public function roles(): BelongsToMany
    {
        return $this->belongsToMany(
            Role::class,
            'user_roles',
            'user_id',
            'role_id'
        );
    }

    public function proposals(): HasMany
    {
        return $this->hasMany(Proposal::class, 'researcher_id');
    }

    public function aiConversations(): HasMany
    {
        return $this->hasMany(AIConversation::class);
    }

    public function aiUsageLogs(): HasMany
    {
        return $this->hasMany(AIUsageLog::class);
    }

    public function assignedProposalRevisions(): BelongsToMany
    {
        return $this->belongsToMany(
            ProposalRevision::class,
            'proposal_revision_evaluators',
            'evaluator_id',
            'proposal_revision_id'
        );
    }

    public function coordinatorInstitutionAssignments(): HasMany
    {
        return $this->hasMany(CoordinatorInstitution::class, 'coordinator_id');
    }

    public function coordinatedInstitutions(): BelongsToMany
    {
        return $this->belongsToMany(
            Institution::class,
            'coordinator_institutions',
            'coordinator_id',
            'institution_id'
        )->withPivot([
            'id',
            'assigned_by',
            'assigned_at',
            'revoked_by',
            'revoked_at',
        ])->wherePivotNull('revoked_at');
    }

    public function evaluationAssignments(): HasMany
    {
        return $this->hasMany(ProposalRevisionEvaluator::class, 'evaluator_id');
    }

    public function coordinatorDecisions(): HasMany
    {
        return $this->hasMany(CoordinatorDecision::class, 'coordinator_id');
    }

    /**
     * Check whether the user has a specific role.
     */
    public function hasRole(string $role): bool
    {
        return $this->hasAnyRole([$role]);
    }

    /**
     * Check whether the user has at least one of the specified roles.
     */
    public function hasAnyRole(array $roles): bool
    {
        if (empty($roles)) {
            return false;
        }

        if ($this->relationLoaded('roles')) {
            return $this->roles->contains(
                fn (Role $userRole) => in_array(
                    $userRole->code,
                    $roles,
                    true
                )
            );
        }

        return $this->roles()
            ->whereIn('code', $roles)
            ->exists();
    }

    /**
     * Assign roles without removing existing ones.
     * Revoke sessions only if the assignment changes.
     */
    public function assignRoles(array $roles): void
    {
        $roleIds = $this->resolveRoleIds($roles);

        $changes = $this->roles()->syncWithoutDetaching($roleIds);

        if (! empty($changes['attached'])) {
            $this->revokeSessions();
        }
    }

    /**
     * Replace all roles with the specified roles.
     * Revoke sessions only if the assignment changes.
     */
    public function syncRoles(array $roles): void
    {
        $roleIds = $this->resolveRoleIds($roles);

        $changes = $this->roles()->sync($roleIds);

        if (
            ! empty($changes['attached']) ||
            ! empty($changes['detached'])
        ) {
            $this->revokeSessions();
        }
    }

    /**
     * Remove a specific role.
     * Revoke sessions only if the role was removed.
     */
    public function removeRole(string $role): void
    {
        $roleModel = Role::where('code', $role)->first();

        if (! $roleModel) {
            throw new InvalidArgumentException(
                'El rol especificado no existe.'
            );
        }

        $removed = $this->roles()->detach($roleModel->id);

        if ($removed > 0) {
            $this->revokeSessions();
        }
    }

    /**
     * Resolve role codes into database role IDs.
     */
    private function resolveRoleIds(array $roles): array
    {
        if (empty($roles)) {
            return [];
        }

        $invalidRoles = array_diff($roles, Role::CODES);

        if (! empty($invalidRoles)) {
            throw new InvalidArgumentException(
                'Uno o más roles especificados no son válidos.'
            );
        }

        $roleIds = Role::whereIn('code', $roles)
            ->pluck('id')
            ->all();

        if (count($roleIds) !== count(array_unique($roles))) {
            throw new InvalidArgumentException(
                'No se encontraron todos los roles especificados.'
            );
        }

        return $roleIds;
    }

    /**
     * Revoke all existing sessions for this user.
     */
    public function revokeSessions(): void
    {
        static::query()
            ->whereKey($this->getKey())
            ->increment('session_version');

        $this->refresh();
    }
}
