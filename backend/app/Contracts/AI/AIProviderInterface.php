<?php

namespace App\Contracts\AI;

use App\Data\AI\AICompletionRequest;
use App\Data\AI\AICompletionResponse;

interface AIProviderInterface
{
    public function name(): string;

    public function model(): ?string;

    public function isConfigured(): bool;

    public function generate(AICompletionRequest $request): AICompletionResponse;
}
