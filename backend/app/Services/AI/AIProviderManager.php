<?php

namespace App\Services\AI;

use App\Contracts\AI\AIProviderInterface;
use App\Exceptions\AI\AIProviderException;
use App\Exceptions\AI\AIProviderNotConfiguredException;
use App\Exceptions\AI\AssistantDisabledException;
use App\Services\AI\Providers\DeepSeekProvider;
use App\Services\AI\Providers\OpenAIProvider;

class AIProviderManager
{
    public function provider(): AIProviderInterface
    {
        return match (config('ai.provider')) {
            'openai' => app(OpenAIProvider::class),
            'deepseek' => app(DeepSeekProvider::class),
            default => throw new AIProviderException(
                'provider_unsupported',
                'El proveedor de IA configurado no está disponible.'
            ),
        };
    }

    public function ensureAvailable(): AIProviderInterface
    {
        $this->ensureEnabled();

        $provider = $this->provider();
        if (! $provider->isConfigured()) {
            throw new AIProviderNotConfiguredException(
                'provider_not_configured',
                'El proveedor de IA no está configurado.'
            );
        }

        return $provider;
    }

    public function ensureEnabled(): void
    {
        if (! config('ai.enabled')) {
            throw new AssistantDisabledException(
                'El asistente de IA está deshabilitado.'
            );
        }
    }

    public function status(): array
    {
        $enabled = (bool) config('ai.enabled');
        $providerName = (string) config('ai.provider');

        try {
            $provider = $this->provider();
        } catch (AIProviderException $exception) {
            return [
                'status' => $enabled ? 'provider_unsupported' : 'disabled',
                'enabled' => $enabled,
                'provider' => $providerName,
                'model' => null,
                'provider_configured' => false,
                'connectivity_checked' => false,
                'message' => $enabled
                    ? $exception->getMessage()
                    : 'El asistente está deshabilitado.',
            ];
        }

        $providerConfigured = $provider->isConfigured();
        if (! $enabled) {
            return [
                'status' => 'disabled',
                'enabled' => false,
                'provider' => $providerName,
                'model' => $provider->model(),
                'provider_configured' => $providerConfigured,
                'connectivity_checked' => false,
                'message' => 'El asistente está deshabilitado.',
            ];
        }

        if (! $providerConfigured) {
            return [
                'status' => 'not_configured',
                'enabled' => true,
                'provider' => $providerName,
                'model' => $provider->model(),
                'provider_configured' => false,
                'connectivity_checked' => false,
                'message' => 'Falta configurar el proveedor y el modelo en el backend.',
            ];
        }

        return [
            'status' => 'configured',
            'enabled' => true,
            'provider' => $providerName,
            'model' => $provider->model(),
            'provider_configured' => true,
            'connectivity_checked' => false,
            'message' => 'La configuración está lista; la conexión se valida al enviar un mensaje.',
        ];
    }
}
