<?php

namespace App\Data\AI;

final readonly class AICompletionResponse
{
    public function __construct(
        public string $content,
        public string $provider,
        public string $model,
        public ?int $inputTokens = null,
        public ?int $outputTokens = null,
        public ?string $finishReason = null,
    ) {}
}
