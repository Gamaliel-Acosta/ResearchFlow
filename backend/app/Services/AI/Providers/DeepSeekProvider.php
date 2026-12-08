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
use Illuminate\Support\Facades\Log;

class DeepSeekProvider implements AIProviderInterface
{
    public function name(): string
    {
        return 'deepseek';
    }

    public function model(): ?string
    {
        $model = config('ai.deepseek.model');

        return is_string($model) && filled($model) ? trim($model) : null;
    }

    public function isConfigured(): bool
    {
        return filled(config('ai.deepseek.api_key'))
            && $this->model() !== null
            && $this->baseUrl() !== null;
    }

    public function generate(AICompletionRequest $request): AICompletionResponse
    {
        if (! config('ai.enabled')) {
            throw new AssistantDisabledException('El asistente de IA está deshabilitado.');
        }

        if (! $this->isConfigured()) {
            throw new AIProviderNotConfiguredException(
                'provider_not_configured',
                'El proveedor DeepSeek no está configurado correctamente.'
            );
        }

        if ($request->maxOutputTokens < 1 || $request->maxOutputTokens > 393216) {
            throw new AIProviderNotConfiguredException(
                'provider_configuration_invalid',
                'El límite de tokens de salida configurado no es válido para DeepSeek.'
            );
        }

        if (
            $request->temperature !== null
            && ($request->temperature < 0 || $request->temperature > 2)
        ) {
            throw new AIProviderNotConfiguredException(
                'provider_configuration_invalid',
                'La temperatura configurada no es válida para DeepSeek.'
            );
        }

        $payload = [
            'model' => $this->model(),
            'messages' => $request->messages,
            'max_tokens' => $request->maxOutputTokens,
        ];

        if ($request->temperature !== null) {
            $payload['temperature'] = $request->temperature;
        }

        try {
            $response = Http::acceptJson()
                ->withToken((string) config('ai.deepseek.api_key'))
                ->withOptions(['allow_redirects' => false])
                ->timeout(max(1, (int) config('ai.timeout', 30)))
                ->post($this->baseUrl().'/chat/completions', $payload);
        } catch (ConnectionException $exception) {
            $exceptionMessage = strtolower($exception->getMessage());
            $isTimeout = (int) $exception->getCode() === 28
                || str_contains($exceptionMessage, 'timed out')
                || str_contains($exceptionMessage, 'timeout');

            throw new AIProviderException(
                $isTimeout ? 'provider_timeout' : 'provider_connection_failed',
                $isTimeout
                    ? 'DeepSeek tardó demasiado en responder.'
                    : 'No fue posible comunicarse con DeepSeek.',
                $exception
            );
        }

        if (! $response->successful()) {
            [$errorCode, $message] = match ($response->status()) {
                401 => [
                    'provider_authentication_failed',
                    'DeepSeek rechazó la autenticación. Revisa la clave configurada en el backend.',
                ],
                402 => [
                    'provider_payment_required',
                    'El proveedor no pudo procesar la solicitud. Contacta al administrador.',
                ],
                429 => [
                    'provider_rate_limited',
                    'DeepSeek limitó temporalmente las solicitudes.',
                ],
                408, 504 => [
                    'provider_timeout',
                    'DeepSeek tardó demasiado en responder.',
                ],
                default => $response->serverError()
                    ? ['provider_unavailable', 'DeepSeek no pudo completar la solicitud.']
                    : ['provider_request_failed', 'DeepSeek no pudo completar la solicitud.'],
            };

            Log::warning('assistant.provider.response.failed', [
                'provider' => $this->name(),
                'model' => $this->model(),
                'http_status' => $response->status(),
                'error_code' => $errorCode,
            ]);

            throw new AIProviderException($errorCode, $message);
        }

        $data = $response->json();
        $content = data_get($data, 'choices.0.message.content');
        $responseModel = data_get($data, 'model');
        $model = is_string($responseModel) && filled($responseModel)
            ? $responseModel
            : (string) $this->model();
        $inputTokens = $this->tokenCount(data_get($data, 'usage.prompt_tokens'));
        $outputTokens = $this->tokenCount(data_get($data, 'usage.completion_tokens'));

        Log::info('assistant.provider.response', [
            'provider' => $this->name(),
            'model' => $model,
            'http_status' => $response->status(),
            'input_tokens' => $inputTokens,
            'output_tokens' => $outputTokens,
        ]);

        if (! is_string($content) || trim($content) === '') {
            throw new AIProviderException(
                'provider_invalid_response',
                'DeepSeek devolvió una respuesta no válida.'
            );
        }

        return new AICompletionResponse(
            content: $content,
            provider: $this->name(),
            model: $model,
            inputTokens: $inputTokens,
            outputTokens: $outputTokens,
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

    private function baseUrl(): ?string
    {
        $baseUrl = trim((string) config('ai.deepseek.base_url'));
        $parts = parse_url($baseUrl);

        if (
            ! is_array($parts)
            || strtolower($parts['scheme'] ?? '') !== 'https'
            || strtolower($parts['host'] ?? '') !== 'api.deepseek.com'
            || isset($parts['user'])
            || isset($parts['pass'])
            || isset($parts['query'])
            || isset($parts['fragment'])
            || (isset($parts['port']) && $parts['port'] !== 443)
        ) {
            return null;
        }

        return rtrim($baseUrl, '/');
    }
}
