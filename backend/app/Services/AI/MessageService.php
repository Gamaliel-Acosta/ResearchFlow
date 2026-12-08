<?php

namespace App\Services\AI;

use App\Data\AI\AICompletionResponse;
use App\Models\AIConversation;
use App\Models\AIMessage;
use App\Models\AIUsageLog;
use App\Models\User;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

class MessageService
{
    public function __construct(
        private readonly ResearchFlowContextService $contextService,
    ) {}

    public function visibleMessages(AIConversation $conversation, User $user): Collection
    {
        $messages = $conversation->messages->sortBy('sequence')->values();
        $messagesBySequence = $messages->keyBy(fn (AIMessage $message) => (int) $message->sequence);

        return $messages
            ->filter(function (AIMessage $message) use ($messagesBySequence, $user) {
                if ($message->role === AIMessage::ROLE_USER) {
                    return true;
                }

                if ($message->role !== AIMessage::ROLE_ASSISTANT) {
                    return false;
                }

                $previousUserMessage = $messagesBySequence->get(((int) $message->sequence) - 1);
                $metadata = $message->metadata ?? [];
                $userMetadata = $previousUserMessage?->metadata ?? [];
                $intent = $metadata['assistant_intent'] ?? null;

                if (
                    ! $previousUserMessage
                    || $previousUserMessage->role !== AIMessage::ROLE_USER
                    || ! is_string($intent)
                    || ($userMetadata['assistant_intent'] ?? null) !== $intent
                ) {
                    return false;
                }

                $messageSources = $this->sourceKeys($metadata['sources'] ?? null);
                if ($messageSources === null) {
                    return false;
                }

                if (is_array($userMetadata['sources'] ?? null)) {
                    $userSources = $this->sourceKeys($userMetadata['sources']);
                    if ($userSources === null || $userSources !== $messageSources) {
                        return false;
                    }
                }

                $currentContext = $this->contextService->retrieve($user, $previousUserMessage->content);
                if ($currentContext['intent'] !== $intent) {
                    return false;
                }

                $currentSources = $this->sourceKeys($currentContext['sources']);
                if ($currentSources === null) {
                    return false;
                }

                if ($messageSources === []) {
                    if ($currentSources !== []) {
                        return false;
                    }

                    return $intent === AssistantIntent::ADMINISTRATION->value
                        ? $currentContext['context'] !== []
                        : $currentContext['context'] === [];
                }

                return collect($messageSources)->every(
                    fn (string $source) => in_array($source, $currentSources, true)
                );
            })
            ->values();
    }

    public function history(
        AIConversation $conversation,
        string $intent,
        array $authorizedSources,
    ): array {
        $noContextIntents = [
            AssistantIntent::GENERAL->value,
            AssistantIntent::AMBIGUOUS->value,
        ];
        $reuseNoContextHistory = in_array($intent, $noContextIntents, true);

        $authorized = $reuseNoContextHistory
            ? collect()
            : collect($authorizedSources)
                ->map(fn ($source) => is_array($source) ? $this->sourceKey($source) : null)
                ->filter()
                ->flip();

        if (! $reuseNoContextHistory && $authorized->isEmpty()) {
            return [];
        }

        return $conversation->messages()
            ->whereIn('role', [AIMessage::ROLE_USER, AIMessage::ROLE_ASSISTANT])
            ->orderByDesc('sequence')
            ->limit((int) config('ai.history_messages', 20))
            ->get()
            ->reverse()
            ->filter(function (AIMessage $message) use (
                $intent,
                $authorized,
                $noContextIntents,
                $reuseNoContextHistory,
            ) {
                $metadata = $message->metadata ?? [];

                if ($reuseNoContextHistory) {
                    return in_array($metadata['assistant_intent'] ?? null, $noContextIntents, true)
                        && ($metadata['sources'] ?? null) === [];
                }

                if (($metadata['assistant_intent'] ?? null) !== $intent) {
                    return false;
                }

                $storedSources = $metadata['sources'] ?? [];
                if (! is_array($storedSources) || $storedSources === []) {
                    return false;
                }

                $messageSources = collect($storedSources)
                    ->map(fn ($source) => is_array($source) ? $this->sourceKey($source) : null)
                    ->filter();

                return $messageSources->count() === count($storedSources)
                    && $messageSources->every(fn (string $source) => $authorized->has($source));
            })
            ->map(fn (AIMessage $message) => [
                'role' => $message->role,
                'content' => $message->content,
            ])
            ->values()
            ->all();
    }

    /**
     * @return Collection<int, AIMessage>
     */
    public function persistExchange(
        AIConversation $conversation,
        string $userContent,
        string $assistantContent,
        string $intent,
        array $sources,
        AICompletionResponse $completion,
    ): Collection {
        return DB::transaction(function () use (
            $conversation,
            $userContent,
            $assistantContent,
            $intent,
            $sources,
            $completion,
        ) {
            $conversation = AIConversation::query()
                ->whereKey($conversation->getKey())
                ->lockForUpdate()
                ->firstOrFail();
            $nextSequence = ((int) $conversation->messages()->max('sequence')) + 1;

            $userMessage = $conversation->messages()->create([
                'sequence' => $nextSequence,
                'role' => AIMessage::ROLE_USER,
                'content' => $userContent,
                'metadata' => [
                    'assistant_intent' => $intent,
                    'sources' => $sources,
                ],
            ]);

            $assistantMessage = $conversation->messages()->create([
                'sequence' => $nextSequence + 1,
                'role' => AIMessage::ROLE_ASSISTANT,
                'content' => $assistantContent,
                'metadata' => [
                    'provider' => $completion->provider,
                    'model' => $completion->model,
                    'finish_reason' => $completion->finishReason,
                    'assistant_intent' => $intent,
                    'sources' => $sources,
                ],
            ]);

            $conversation->update([
                'provider' => $completion->provider,
                'model' => $completion->model,
            ]);

            AIUsageLog::query()->create([
                'user_id' => $conversation->user_id,
                'conversation_id' => $conversation->id,
                'provider' => $completion->provider,
                'model' => $completion->model,
                'input_tokens' => $completion->inputTokens,
                'output_tokens' => $completion->outputTokens,
                'status' => 'succeeded',
            ]);

            return collect([$userMessage, $assistantMessage]);
        });
    }

    private function sourceKey(array $source): ?string
    {
        if (! is_string($source['type'] ?? null) || ! is_string($source['id'] ?? null)) {
            return null;
        }

        return $source['type'].':'.$source['id'];
    }

    private function sourceKeys(mixed $sources): ?array
    {
        if (! is_array($sources)) {
            return null;
        }

        $keys = [];
        foreach ($sources as $source) {
            if (! is_array($source)) {
                return null;
            }

            $key = $this->sourceKey($source);
            if ($key === null) {
                return null;
            }

            $keys[] = $key;
        }

        return array_values(array_unique($keys));
    }
}
