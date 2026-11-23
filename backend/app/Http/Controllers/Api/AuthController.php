<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;

class AuthController extends Controller
{
    public function login(Request $request)
    {
        $credentials = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required', 'string'],
        ]);

        $key = Str::lower($credentials['email'])
            . '|' . $request->ip();

        if (RateLimiter::tooManyAttempts($key, 5)) {
            return response()->json([
                'message' => 'Demasiados intentos. Intenta nuevamente más tarde.',
            ], 429);
        }

        $user = \App\Models\User::where(
            'email',
            $credentials['email']
        )->where('active', true)->first();

        if (
            !$user ||
            !Auth::guard('web')->attempt([
                'email' => $credentials['email'],
                'password' => $credentials['password'],
                'active' => true,
            ])
        ) {
            RateLimiter::hit($key, 60);

            return response()->json([
                'message' => 'Credenciales incorrectas.',
            ], 401);
        }

        RateLimiter::clear($key);

        $request->session()->regenerate();

        $user->load('roles');

        $request->session()->put(
            'session_version',
            (int) $user->session_version
        );

        return response()->json([
            'message' => 'Inicio de sesión exitoso.',
            'user' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'roles' => $user->roles->pluck('code'),
            ],
        ]);
    }

    public function logout(Request $request)
    {
        Auth::guard('web')->logout();

        $request->session()->invalidate();

        $request->session()->regenerateToken();

        return response()->json([
            'message' => 'Sesión cerrada correctamente.',
        ]);
    }

    public function me(Request $request)
    {
        $user = $request->user();

        $user->load('roles');

        return response()->json([
            'user' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'roles' => $user->roles->pluck('code'),
            ],
        ]);
    }
}
