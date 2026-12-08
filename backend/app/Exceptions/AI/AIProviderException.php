<?php

namespace App\Exceptions\AI;

use RuntimeException;

class AIProviderException extends RuntimeException
{
    public function __construct(
        private readonly string $providerErrorCode,
        string $message,
        ?\Throwable $previous = null,
    ) {
        parent::__construct($message, 0, $previous);
    }

    public function providerErrorCode(): string
    {
        return $this->providerErrorCode;
    }
}
