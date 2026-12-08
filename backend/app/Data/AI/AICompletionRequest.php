<?php

namespace App\Data\AI;

final readonly class AICompletionRequest
{
    /**
     * @param  list<array{role: string, content: string}>  $messages
     */
    public function __construct(
        public array $messages,
        public int $maxOutputTokens,
        public ?float $temperature = null,
    ) {}
}
