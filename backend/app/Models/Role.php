<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;

class Role extends Model
{
    use HasUuids;

    public const RESEARCHER = 'researcher';
    public const STUDENT = 'student';
    public const COORDINATOR = 'coordinator';
    public const EVALUATOR = 'evaluator';
    public const ADMIN = 'admin';

    public const CODES = [
        self::RESEARCHER,
        self::STUDENT,
        self::COORDINATOR,
        self::EVALUATOR,
        self::ADMIN,
    ];

    public $timestamps = false;

    protected $fillable = [
        'code',
    ];

    public function users(): BelongsToMany
    {
        return $this->belongsToMany(
            User::class,
            'user_roles',
            'role_id',
            'user_id'
        );
    }
}
