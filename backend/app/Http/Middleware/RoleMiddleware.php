<?php

namespace App\Http\Middleware;

use App\Models\Role;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class RoleMiddleware
{
    /**
     * Handle an incoming request.
     */
    public function handle(
        Request $request,
        Closure $next,
        string ...$roles
    ): Response {
        $user = $request->user();

        // No authenticated user.
        if (!$user) {
            return response()->json([
                'message' => 'No autenticado.',
            ], 401);
        }

        // Disabled accounts cannot access protected routes.
        if (!$user->active) {
            return response()->json([
                'message' => 'La cuenta está desactivada.',
            ], 403);
        }

        // Reject invalid or empty role definitions.
        if (
            empty($roles) ||
            array_diff($roles, Role::CODES)
        ) {
            return response()->json([
                'message' => 'Configuración de roles inválida.',
            ], 403);
        }

        // Verify the user's assigned roles.
        if (!$user->hasAnyRole($roles)) {
            return response()->json([
                'message' => 'No tienes permisos para acceder a este recurso.',
            ], 403);
        }

        return $next($request);
    }
}
