<?php

namespace App\Contracts\AI;

interface DocumentChunkerInterface
{
    /**
     * @return list<array{content: string, position: int, metadata: array}>
     */
    public function chunk(string $text, array $metadata = []): array;
}
