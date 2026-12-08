<?php

namespace App\Contracts\AI;

interface DocumentTextExtractorInterface
{
    public function extract(string $sourcePath, string $mimeType): string;
}
