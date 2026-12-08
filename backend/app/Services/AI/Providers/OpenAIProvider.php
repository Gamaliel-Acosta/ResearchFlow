<?php

namespace App\Services\AI\Providers;

use App\Contracts\AI\AIProviderInterface;
use App\Data\AI\AICompletionRequest;
use App\Data\AI\AICompletionResponse;
use App\Exceptions\AI\AIProviderException;
use App\Exceptions\AI\AIProviderNotConfiguredException;
use App\Exceptions\AI\AssistantDisabledException;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;

class OpenAIProvider implements AIProviderInterface
{
    public function name(): string
    {
        return 'openai';
    }

    public function model(): ?string
    {
        $model = config('ai.openai.model');

        return is_string($model) && filled($model) ? trim($model) : null;
    }

    public function isConfigured(): bool
    {
        return filled(config('ai.openai.api_key'))
            && $this->model() !== null;
    }

    public function generate(AICompletionRequest $request): AICompletionResponse
    {
        if (! config('ai.enabled')) {
            throw new AssistantDisabledException('El asistente de IA está deshabilitado.');
        }

        if (! $this->isConfigured()) {
            throw new AIProviderNotConfiguredException(
                'provider_not_configured',
                'El proveedor de IA no está configurado.'
            );
        }

        $tokenParameter = config('ai.openai.token_limit_parameter');
        if (! in_array($tokenParameter, ['max_completion_tokens', 'max_tokens'], true)) {
            throw new AIProviderNotConfiguredException(
                'provider_configuration_invalid',
                'La configuración del proveedor de IA no es válida.'
            );
        }

        $payload = [
            'model' => $this->model(),
            'messages' => $request->messages,
            $tokenParameter => $request->maxOutputTokens,
        ];

        if (
            $request->temperature !== null
            && config('ai.openai.supports_temperature')
        ) {
            $payload['temperature'] = $request->temperature;
        }

        try {
            $response = Http::acceptJson()
                ->withToken((string) config('ai.openai.api_key'))
                ->withOptions(['allow_redirects' => false])
                ->timeout(max(1, (int) config('ai.timeout', 30)))
                ->post('https://api.openai.com/v1/chat/completions', $payload);
        } catch (ConnectionException $exception) {
            throw new AIProviderException(
                'provider_connection_failed',
                'No fue posible comunicarse con el proveedor de IA.',
                $exception
            );
        }

        if (! $response->successful()) {
            throw new AIProviderException(
                'provider_request_failed',
                'El proveedor de IA no pudo completar la solicitud.'
            );
        }

        $data = $response->json();
        $content = data_get($data, 'choices.0.message.content');
        if (! is_string($content) || trim($content) === '') {
            throw new AIProviderException(
                'provider_invalid_response',
                'El proveedor de IA devolvió una respuesta no válida.'
            );
        }

        $responseModel = data_get($data, 'model');

        return new AICompletionResponse(
            content: $content,
            provider: $this->name(),
            model: is_string($responseModel) && filled($responseModel)
                ? $responseModel
                : (string) $this->model(),
            inputTokens: $this->tokenCount(data_get($data, 'usage.prompt_tokens')),
            outputTokens: $this->tokenCount(data_get($data, 'usage.completion_tokens')),
            finishReason: is_string(data_get($data, 'choices.0.finish_reason'))
                ? data_get($data, 'choices.0.finish_reason')
                : null,
        );
    }

    private function tokenCount(mixed $value): ?int
    {
        $tokenCount = filter_var(
            $value,
            FILTER_VALIDATE_INT,
            ['options' => ['min_range' => 0]],
        );

        return $tokenCount === false ? null : $tokenCount;
    }
}
