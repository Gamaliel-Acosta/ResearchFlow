<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class CoordinatorDecision extends Model
{
    use HasUuids;

    public const DECISIONS = [
        'favorable',
        'requires_changes',
        'unfavorable',
    ];

    protected $fillable = [
        'proposal_id',
        'revision_id',
        'coordinator_id',
        'decision_number',
        'decision',
        'observations',
        'decided_at',
    ];

    protected function casts(): array
    {
        return [
            'decided_at' => 'datetime',
        ];
    }

    public function proposal(): BelongsTo
    {
        return $this->belongsTo(Proposal::class);
    }

    public function revision(): BelongsTo
    {
        return $this->belongsTo(ProposalRevision::class, 'revision_id');
    }

    public function coordinator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'coordinator_id');
    }
}
