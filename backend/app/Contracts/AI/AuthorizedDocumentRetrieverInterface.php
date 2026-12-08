<?php

namespace App\Contracts\AI;

use App\Models\User;

interface AuthorizedDocumentRetrieverInterface
{
    /**
     * @return list<array{content: string, source: array}>
     */
    public function retrieve(User $user, string $query, int $limit = 5): array;
}
