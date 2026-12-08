<?php

namespace App\Http\Controllers\Api\AI;

use App\Exceptions\AI\AIProviderException;
use App\Exceptions\AI\AIProviderNotConfiguredException;
use App\Exceptions\AI\AssistantDisabledException;
use App\Http\Controllers\Controller;
use App\Http\Requests\AI\SendMessageRequest;
use App\Services\AI\AIProviderManager;
use App\Services\AI\ConversationService;
use Illuminate\Http\JsonResponse;

class AssistantController extends Controller
{
    public function status(AIProviderManager $providerManager): JsonResponse
    {
        return response()->json(['data' => $providerManager->status()]);
    }

    public function chat(
        SendMessageRequest $request,
        ConversationService $conversations,
    ): JsonResponse {
        try {
            $result = $conversations->chat(
                $request->user(),
                $request->validated('conversation_id'),
                trim($request->validated('message')),
            );
        } catch (AssistantDisabledException) {
            return response()->json([
                'error' => [
                    'code' => 'assistant_disabled',
                    'message' => 'El asistente de IA está deshabilitado.',
                ],
            ], 503);
        } catch (AIProviderNotConfiguredException $exception) {
            return response()->json([
                'error' => [
                    'code' => $exception->providerErrorCode(),
                    'message' => 'El proveedor de IA no está configurado. Contacta al administrador.',
                ],
            ], 503);
        } catch (AIProviderException $exception) {
            return response()->json([
                'error' => [
                    'code' => $exception->providerErrorCode(),
                    'message' => 'No fue posible obtener una respuesta del proveedor de IA.',
                ],
            ], 502);
        }

        return response()->json(['data' => $result]);
    }
}
