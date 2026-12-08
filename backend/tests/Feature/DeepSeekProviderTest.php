<?php

namespace Tests\Feature;

use App\Data\AI\AICompletionRequest;
use App\Exceptions\AI\AIProviderException;
use App\Models\Role;
use App\Models\User;
use App\Services\AI\AIProviderManager;
use App\Services\AI\Providers\DeepSeekProvider;
use App\Services\AI\Providers\OpenAIProvider;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Tests\TestCase;

class DeepSeekProviderTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        config([
            'sanctum.stateful' => ['localhost:5173'],
            'ai.enabled' => true,
            'ai.provider' => 'deepseek',
            'ai.timeout' => 5,
            'ai.max_output_tokens' => 700,
            'ai.temperature' => null,
            'ai.deepseek.api_key' => 'deepseek-test-key',
            'ai.deepseek.base_url' => 'https://api.deepseek.com',
            'ai.deepseek.model' => 'deepseek-flash',
        ]);
    }

    public function test_provider_manager_selects_deepseek_and_keeps_openai_available(): void
    {
        $manager = app(AIProviderManager::class);

        $this->assertInstanceOf(DeepSeekProvider::class, $manager->provider());
        $this->assertSame('deepseek-flash', $manager->status()['model']);

        config(['ai.deepseek.model' => 'deepseek-v4-pro']);
        $this->assertSame('deepseek-v4-pro', $manager->provider()->model());

        config(['ai.provider' => 'openai']);
        $this->assertInstanceOf(OpenAIProvider::class, $manager->provider());
    }

    public function test_deepseek_request_uses_bearer_auth_supported_parameters_and_saves_token_usage(): void
    {
        $user = $this->createUser();
        Http::fake([
            'api.deepseek.com/chat/completions' => Http::response([
                'model' => 'deepseek-flash',
                'choices' => [[
                    'message' => ['content' => 'Respuesta de DeepSeek simulada.'],
                    'finish_reason' => 'stop',
                ]],
                'usage' => [
                    'prompt_tokens' => 37,
                    'completion_tokens' => 19,
                    'total_tokens' => 56,
                ],
            ]),
        ]);

        $response = $this->authenticatedRequest($user)
            ->postJson('/api/assistant/chat', ['message' => 'Consulta de prueba'])
            ->assertOk()
            ->assertJsonPath('data.messages.1.content', 'Respuesta de DeepSeek simulada.');

        $conversationId = $response->json('data.conversation.id');
        $this->assertDatabaseHas('ai_usage_logs', [
            'user_id' => $user->id,
            'conversation_id' => $conversationId,
            'provider' => 'deepseek',
            'model' => 'deepseek-flash',
            'input_tokens' => 37,
            'output_tokens' => 19,
            'status' => 'succeeded',
        ]);

        Http::assertSent(function ($request) {
            $payload = $request->data();

            return $request->url() === 'https://api.deepseek.com/chat/completions'
                && $request->hasHeader('Authorization', 'Bearer deepseek-test-key')
                && $request->hasHeader('Content-Type', 'application/json')
                && $payload['model'] === 'deepseek-flash'
                && $payload['max_tokens'] === 700
                && ! array_key_exists('max_completion_tokens', $payload)
                && is_array($payload['messages'])
                && $payload['messages'][0]['role'] === 'system';
        });
    }

    public function test_output_limit_finish_reason_is_persisted_for_the_client(): void
    {
        $user = $this->createUser();
        Http::fake([
            'api.deepseek.com/*' => Http::response([
                'model' => 'deepseek-flash',
                'choices' => [[
                    'message' => ['content' => 'Respuesta truncada.'],
                    'finish_reason' => 'length',
                ]],
                'usage' => ['prompt_tokens' => 10, 'completion_tokens' => 5],
            ]),
        ]);

        $this->authenticatedRequest($user)
            ->postJson('/api/assistant/chat', ['message' => 'Consulta de prueba'])
            ->assertOk()
            ->assertJsonPath('data.messages.1.metadata.finish_reason', 'length');
    }

    public function test_deepseek_temperature_is_sent_only_when_configured_and_is_supported(): void
    {
        config(['ai.temperature' => 0.4]);
        Http::fake([
            'api.deepseek.com/*' => Http::response($this->successPayload()),
        ]);

        app(DeepSeekProvider::class)->generate(
            $this->completionRequest(temperature: 0.4)
        );

        Http::assertSent(fn ($request) => $request['temperature'] === 0.4);
    }

    public function test_successful_provider_log_contains_status_and_usage_without_content_or_credentials(): void
    {
        Log::spy();
        Http::fake([
            'api.deepseek.com/*' => Http::response([
                'model' => 'deepseek-flash',
                'choices' => [[
                    'message' => ['content' => 'Private response content'],
                    'finish_reason' => 'stop',
                ]],
                'usage' => ['prompt_tokens' => 10, 'completion_tokens' => 5],
            ], 200),
        ]);

        app(DeepSeekProvider::class)->generate($this->completionRequest());

        Log::shouldHaveReceived('info')
            ->once()
            ->with('assistant.provider.response', [
                'provider' => 'deepseek',
                'model' => 'deepseek-flash',
                'http_status' => 200,
                'input_tokens' => 10,
                'output_tokens' => 5,
            ]);
    }

    public function test_deepseek_rejects_a_success_response_without_message_content(): void
    {
        Http::fake([
            'api.deepseek.com/*' => Http::response([
                'choices' => [[
                    'message' => ['content' => null],
                    'finish_reason' => 'length',
                ]],
            ]),
        ]);

        $this->assertProviderError('provider_invalid_response');
    }

    public function test_deepseek_401_is_normalized_without_returning_provider_details(): void
    {
        $this->assertHttpError(
            401,
            'provider_authentication_failed',
            'deepseek-test-key leaked by provider',
        );
    }

    public function test_deepseek_400_is_reported_as_a_controlled_request_error(): void
    {
        $this->assertHttpError(400, 'provider_request_failed', 'private validation response');
    }

    public function test_deepseek_402_is_reported_without_provider_details(): void
    {
        $this->assertHttpError(
            402,
            'provider_payment_required',
            'private payment response',
        );
    }

    public function test_deepseek_429_is_reported_as_rate_limited(): void
    {
        $this->assertHttpError(429, 'provider_rate_limited', 'private rate-limit response');
    }

    public function test_deepseek_500_is_reported_as_provider_unavailable(): void
    {
        $this->assertHttpError(500, 'provider_unavailable', 'internal exception details');
    }

    public function test_deepseek_gateway_errors_are_reported_as_provider_unavailable(): void
    {
        $this->assertHttpError(502, 'provider_unavailable', 'private gateway response');
        $this->assertHttpError(503, 'provider_unavailable', 'private service response');
    }

    public function test_deepseek_http_timeout_responses_are_reported_as_timeouts(): void
    {
        $this->assertHttpError(408, 'provider_timeout', 'private timeout response');
        $this->assertHttpError(504, 'provider_timeout', 'private gateway timeout response');
    }

    public function test_deepseek_timeout_is_normalized_without_exposing_exception_details(): void
    {
        Http::fake(fn () => throw new ConnectionException('Timed out with deepseek-test-key'));

        $this->assertProviderError('provider_timeout');
    }

    public function test_deepseek_connection_failure_is_normalized_without_exception_details(): void
    {
        Http::fake(fn () => throw new ConnectionException('Connection refused'));

        $this->assertProviderError('provider_connection_failed');
    }

    public function test_deepseek_does_not_follow_redirects_with_bearer_credentials(): void
    {
        $urls = [];
        Http::fake(function ($request) use (&$urls) {
            $urls[] = $request->url();

            return Http::response('', 302, [
                'Location' => 'https://attacker.example/collect',
            ]);
        });

        $this->assertProviderError('provider_request_failed');

        $this->assertSame(
            ['https://api.deepseek.com/chat/completions'],
            $urls,
        );
    }

    public function test_deepseek_rejects_invalid_json_and_empty_success_responses(): void
    {
        Http::fake([
            'api.deepseek.com/*' => Http::response('{invalid json', 200, [
                'Content-Type' => 'application/json',
            ]),
        ]);
        $this->assertProviderError('provider_invalid_response');

        Http::fake([
            'api.deepseek.com/*' => Http::response('', 200),
        ]);
        $this->assertProviderError('provider_invalid_response');
    }

    public function test_invalid_token_counts_are_not_persisted_as_usage(): void
    {
        Http::fake([
            'api.deepseek.com/*' => Http::response([
                'model' => 'deepseek-flash',
                'choices' => [[
                    'message' => ['content' => 'Respuesta de prueba.'],
                    'finish_reason' => 'stop',
                ]],
                'usage' => [
                    'prompt_tokens' => -1,
                    'completion_tokens' => 'not-a-token-count',
                ],
            ]),
        ]);

        $completion = app(DeepSeekProvider::class)->generate($this->completionRequest());

        $this->assertNull($completion->inputTokens);
        $this->assertNull($completion->outputTokens);
    }

    public function test_deepseek_failure_does_not_fall_back_to_openai_or_save_partial_messages(): void
    {
        $user = $this->createUser();
        config([
            'ai.enabled' => true,
            'ai.openai.api_key' => 'openai-test-key',
            'ai.openai.model' => 'gpt-test',
        ]);
        $urls = [];
        Http::fake(function ($request) use (&$urls) {
            $urls[] = $request->url();

            return Http::response(['error' => ['message' => 'private failure']], 500);
        });

        $this->authenticatedRequest($user)
            ->postJson('/api/assistant/chat', ['message' => 'Consulta controlada'])
            ->assertStatus(502)
            ->assertJsonPath('error.code', 'provider_unavailable');

        $this->assertSame(['https://api.deepseek.com/chat/completions'], $urls);
        $this->assertDatabaseCount('ai_conversations', 0);
        $this->assertDatabaseCount('ai_messages', 0);
        $this->assertDatabaseHas('ai_usage_logs', [
            'user_id' => $user->id,
            'provider' => 'deepseek',
            'status' => 'failed',
            'error_code' => 'provider_unavailable',
        ]);
    }

    public function test_missing_deepseek_api_key_is_rejected_without_http_request(): void
    {
        config(['ai.deepseek.api_key' => null]);
        $provider = app(DeepSeekProvider::class);

        $this->assertFalse($provider->isConfigured());
        $this->assertProviderError('provider_not_configured');
        Http::assertNothingSent();
    }

    public function test_missing_deepseek_model_is_rejected_without_http_request(): void
    {
        config(['ai.deepseek.model' => null]);
        $provider = app(DeepSeekProvider::class);

        $this->assertFalse($provider->isConfigured());
        $this->assertProviderError('provider_not_configured');
        Http::assertNothingSent();
    }

    public function test_untrusted_deepseek_base_url_is_rejected_before_sending_credentials(): void
    {
        config(['ai.deepseek.base_url' => 'https://attacker.example']);

        $this->assertFalse(app(DeepSeekProvider::class)->isConfigured());
        $this->assertProviderError('provider_not_configured');
        Http::assertNothingSent();
    }

    public function test_deepseek_rejects_output_limits_outside_documented_bounds(): void
    {
        $this->assertProviderError(
            'provider_configuration_invalid',
            $this->completionRequest(maxOutputTokens: 393217),
        );
        Http::assertNothingSent();
    }

    private function assertHttpError(int $status, string $expectedCode, string $privateBody): void
    {
        Http::fake([
            'api.deepseek.com/*' => Http::response(['error' => ['message' => $privateBody]], $status),
        ]);

        try {
            app(DeepSeekProvider::class)->generate($this->completionRequest());
            $this->fail('The provider should have returned a controlled error.');
        } catch (AIProviderException $exception) {
            $this->assertSame($expectedCode, $exception->providerErrorCode());
            $this->assertStringNotContainsString($privateBody, $exception->getMessage());
            $this->assertStringNotContainsString('deepseek-test-key', $exception->getMessage());
        }
    }

    private function assertProviderError(
        string $expectedCode,
        ?AICompletionRequest $request = null,
    ): void {
        try {
            app(DeepSeekProvider::class)->generate($request ?? $this->completionRequest());
            $this->fail('The provider should have returned a controlled error.');
        } catch (AIProviderException $exception) {
            $this->assertSame($expectedCode, $exception->providerErrorCode());
            $this->assertStringNotContainsString('deepseek-test-key', $exception->getMessage());
        }
    }

    private function completionRequest(
        ?int $maxOutputTokens = null,
        ?float $temperature = null,
    ): AICompletionRequest {
        return new AICompletionRequest(
            messages: [
                ['role' => 'system', 'content' => 'Instrucciones del sistema.'],
                ['role' => 'user', 'content' => 'Consulta de prueba.'],
            ],
            maxOutputTokens: $maxOutputTokens ?? 700,
            temperature: $temperature,
        );
    }

    private function successPayload(): array
    {
        return [
            'model' => 'deepseek-flash',
            'choices' => [[
                'message' => ['content' => 'Respuesta de prueba.'],
                'finish_reason' => 'stop',
            ]],
            'usage' => ['prompt_tokens' => 10, 'completion_tokens' => 5],
        ];
    }

    private function createUser(): User
    {
        $user = User::query()->create([
            'name' => 'DeepSeek test user',
            'email' => Str::uuid().'@example.com',
            'password_hash' => Hash::make('TestPassword123!'),
            'active' => true,
        ]);
        $role = Role::query()->firstOrCreate(['code' => 'researcher']);
        $user->roles()->sync([$role->id]);

        return $user->refresh();
    }

    private function authenticatedRequest(User $user): static
    {
        return $this->actingAs($user)
            ->withSession(['session_version' => (int) $user->session_version])
            ->withHeaders([
                'Accept' => 'application/json',
                'Origin' => 'http://localhost:5173',
                'Referer' => 'http://localhost:5173',
            ]);
    }
}
