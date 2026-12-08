<?php

namespace App\Services\AI;

use App\Data\AI\AICompletionRequest;
use App\Exceptions\AI\AIProviderException;
use App\Models\AIConversation;
use App\Models\AIMessage;
use App\Models\AIUsageLog;
use App\Models\User;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

class ConversationService
{
    public function __construct(
        private readonly AIProviderManager $providerManager,
        private readonly ResearchFlowContextService $contextService,
        private readonly AssistantPromptService $promptService,
        private readonly MessageService $messageService,
    ) {}

    public function listFor(User $user): Collection
    {
        return AIConversation::query()
            ->where('user_id', $user->id)
            ->withCount('messages')
            ->latest('updated_at')
            ->get();
    }

    public function create(User $user, ?string $title = null): AIConversation
    {
        return AIConversation::query()->create([
            'user_id' => $user->id,
            'title' => $title ? Str::limit(trim($title), 120, '') : null,
        ]);
    }

    public function findForUser(User $user, string $conversationId): AIConversation
    {
        return AIConversation::query()
            ->where('user_id', $user->id)
            ->whereKey($conversationId)
            ->with(['messages' => fn ($query) => $query->orderByDesc('sequence')->limit(100)])
            ->firstOrFail();
    }

    public function delete(AIConversation $conversation): void
    {
        $conversation->delete();
    }

    public function chat(User $user, ?string $conversationId, string $content): array
    {
        $this->providerManager->ensureEnabled();
        $conversation = $conversationId
            ? $this->findForUser($user, $conversationId)
            : null;
        $contextResult = $this->contextService->retrieve($user, $content);
        $history = $conversation
            ? $this->messageService->history(
                $conversation,
                $contextResult['intent'],
                $contextResult['sources'],
            )
            : [];
        $messages = $this->promptService->build(
            $history,
            $content,
            $contextResult['context'],
            $contextResult['intent'],
        );
        try {
            $provider = $this->providerManager->ensureAvailable();
        } catch (AIProviderException $exception) {
            Log::warning('assistant.provider.unavailable', [
                'intent' => $contextResult['intent'],
                'context_types' => $contextResult['context_types'],
                'provider' => config('ai.provider'),
                'error_code' => $exception->providerErrorCode(),
            ]);

            throw $exception;
        }

        Log::info('assistant.context.selected', [
            'intent' => $contextResult['intent'],
            'context_types' => $contextResult['context_types'],
            'record_counts' => $contextResult['record_counts'],
            'provider' => $provider->name(),
        ]);

        try {
            $completion = $provider->generate(new AICompletionRequest(
                messages: $messages,
                maxOutputTokens: max(1, (int) config('ai.max_output_tokens', 1500)),
                temperature: config('ai.temperature') !== null
                    ? (float) config('ai.temperature')
                    : null,
            ));
        } catch (AIProviderException $exception) {
            AIUsageLog::query()->create([
                'user_id' => $user->id,
                'conversation_id' => $conversation?->id,
                'provider' => $provider->name(),
                'model' => $provider->model(),
                'status' => 'failed',
                'error_code' => $exception->providerErrorCode(),
            ]);
            Log::warning('assistant.completion.failed', [
                'intent' => $contextResult['intent'],
                'provider' => $provider->name(),
                'error_code' => $exception->providerErrorCode(),
            ]);

            throw $exception;
        }

        [$conversation, $savedMessages] = DB::transaction(function () use (
            $conversation,
            $user,
            $content,
            $contextResult,
            $completion,
        ) {
            $record = $conversation ?? $this->create($user, Str::limit(trim($content), 120, ''));
            $savedMessages = $this->messageService->persistExchange(
                $record,
                $content,
                $completion->content,
                $contextResult['intent'],
                $contextResult['sources'],
                $completion,
            );
            $record->refresh();

            return [$record, $savedMessages];
        });

        Log::info('assistant.completion.succeeded', [
            'intent' => $contextResult['intent'],
            'context_types' => $contextResult['context_types'],
            'record_counts' => $contextResult['record_counts'],
            'provider' => $provider->name(),
        ]);

        return [
            'conversation' => $this->serializeConversation($conversation->fresh()),
            'messages' => $savedMessages->map(fn (AIMessage $message) => $this->serializeMessage($message))->all(),
        ];
    }

    private function serializeConversation(AIConversation $conversation): array
    {
        return [
            'id' => $conversation->id,
            'title' => $conversation->title,
            'provider' => $conversation->provider,
            'model' => $conversation->model,
            'messages_count' => $conversation->messages()->count(),
            'created_at' => $conversation->created_at?->toISOString(),
            'updated_at' => $conversation->updated_at?->toISOString(),
        ];
    }

    private function serializeMessage(AIMessage $message): array
    {
        return [
            'id' => $message->id,
            'role' => $message->role,
            'content' => $message->content,
            'metadata' => $message->role === AIMessage::ROLE_ASSISTANT
                ? $message->metadata
                : null,
            'created_at' => $message->created_at?->toISOString(),
        ];
    }
}
