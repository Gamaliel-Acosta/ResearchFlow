<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Contracts\Cache\LockProvider;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Symfony\Component\HttpFoundation\Response;

class PreventConcurrentAssistantChat
{
    public function handle(Request $request, Closure $next): Response
    {
        $userId = $request->user()?->getAuthIdentifier();
        if ($userId === null) {
            return $next($request);
        }

        $cache = Cache::store();
        if (! ($cache->getStore() instanceof LockProvider)) {
            return response()->json([
                'error' => [
                    'code' => 'assistant_concurrency_control_unavailable',
                    'message' => 'El asistente no está disponible temporalmente.',
                ],
            ], 503);
        }

        $leaseSeconds = max(60, 2 * (int) config('ai.timeout', 30));
        $lock = $cache->lock(
            'assistant:chat:user:'.hash('sha256', (string) $userId),
            $leaseSeconds,
        );

        if (! $lock->get()) {
            return response()->json([
                'error' => [
                    'code' => 'assistant_request_in_progress',
                    'message' => 'Ya hay una solicitud del asistente en curso. Espera a que termine.',
                ],
            ], 429);
        }

        try {
            $globalLock = null;
            $maxConcurrentRequests = max(
                1,
                (int) config('ai.global_max_concurrent_requests', 10),
            );

            for ($slot = 0; $slot < $maxConcurrentRequests; $slot++) {
                $candidate = $cache->lock('assistant:chat:global:'.$slot, $leaseSeconds);
                if ($candidate->get()) {
                    $globalLock = $candidate;
                    break;
                }
            }

            if ($globalLock === null) {
                return response()->json([
                    'error' => [
                        'code' => 'assistant_capacity_reached',
                        'message' => 'El servicio está atendiendo otras solicitudes. Inténtalo de nuevo en un momento.',
                    ],
                ], 429);
            }

            return $next($request);
        } finally {
            if ($globalLock !== null) {
                $globalLock->release();
            }
            $lock->release();
        }
    }
}
