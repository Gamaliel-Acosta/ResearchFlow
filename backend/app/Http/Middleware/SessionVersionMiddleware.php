<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Symfony\Component\HttpFoundation\Response;

class SessionVersionMiddleware
{
    public function handle(
        Request $request,
        Closure $next
    ): Response {
        $user = $request->user();

        if (!$user) {
            return response()->json([
                'message' => 'No autenticado.',
            ], 401);
        }

        if (!$user->active) {
            Auth::guard('web')->logout();

            $request->session()->invalidate();
            $request->session()->regenerateToken();

            return response()->json([
                'message' => 'La cuenta está desactivada.',
            ], 403);
        }

        $sessionVersion = $request->session()->get(
            'session_version'
        );

        if (
            $sessionVersion === null ||
            (int) $sessionVersion !== (int) $user->session_version
        ) {
            Auth::guard('web')->logout();

            $request->session()->invalidate();
            $request->session()->regenerateToken();

            return response()->json([
                'message' => 'La sesión ha sido revocada. Inicia sesión nuevamente.',
            ], 401);
        }

        return $next($request);
    }
}
