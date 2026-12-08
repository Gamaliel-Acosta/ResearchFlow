<?php

namespace App\Http\Controllers\Api\AI;

use App\Http\Controllers\Controller;
use App\Http\Requests\AI\StoreConversationRequest;
use App\Models\AIConversation;
use App\Models\AIMessage;
use App\Services\AI\ConversationService;
use App\Services\AI\MessageService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ConversationController extends Controller
{
    public function index(Request $request, ConversationService $conversations): JsonResponse
    {
        $data = $conversations->listFor($request->user())
            ->map(fn (AIConversation $conversation) => $this->summary($conversation))
            ->all();

        return response()->json(['data' => $data]);
    }

    public function store(
        StoreConversationRequest $request,
        ConversationService $conversations,
    ): JsonResponse {
        $conversation = $conversations->create(
            $request->user(),
            $request->validated('title'),
        );

        return response()->json([
            'data' => $this->summary($conversation),
        ], 201);
    }

    public function show(
        Request $request,
        string $conversation,
        ConversationService $conversations,
        MessageService $messages,
    ): JsonResponse {
        $record = $conversations->findForUser($request->user(), $conversation);
        $visibleMessages = $messages->visibleMessages($record, $request->user());
        $summary = $this->summary($record);
        $summary['messages_count'] = $visibleMessages->count();

        return response()->json([
            'data' => [
                ...$summary,
                'messages' => $visibleMessages
                    ->map(fn (AIMessage $message) => $this->message($message))
                    ->all(),
            ],
        ]);
    }

    public function destroy(Request $request, string $conversation): JsonResponse
    {
        $record = AIConversation::query()
            ->where('user_id', $request->user()->id)
            ->whereKey($conversation)
            ->firstOrFail();
        $record->delete();

        return response()->json([], 204);
    }

    private function summary(AIConversation $conversation): array
    {
        return [
            'id' => $conversation->id,
            'title' => $conversation->title,
            'provider' => $conversation->provider,
            'model' => $conversation->model,
            'messages_count' => $conversation->messages_count
                ?? $conversation->messages()->count(),
            'created_at' => $conversation->created_at?->toISOString(),
            'updated_at' => $conversation->updated_at?->toISOString(),
        ];
    }

    private function message(AIMessage $message): array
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
