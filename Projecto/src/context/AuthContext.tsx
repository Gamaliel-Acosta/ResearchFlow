import {
  useCallback,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { authService } from '../services/auth';
import type { AuthUser, RoleCode } from '../types/auth';
import { AuthContext } from './AuthContextCore';

interface AuthProviderProps {
  children: ReactNode;
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);

  const clearSessionNotice = useCallback(() => {
    setSessionNotice(null);
  }, []);

  // Comprobar si existe una sesión al iniciar la aplicación.
  useEffect(() => {
    let active = true;

    authService
      .me()
      .then((authenticatedUser) => {
        if (active) {
          setUser(authenticatedUser);
        }
      })
      .catch(() => {
        if (active) {
          setUser(null);
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    // Escuchar eventos de sesión revocada o expirada disparados por Axios interceptor
    const handleSessionExpired = (e: Event) => {
      const customEvent = e as CustomEvent<{ message?: string }>;
      setUser(null);
      setSessionNotice(
        customEvent.detail?.message ||
          'Tu sesión ha expirado. Por favor, ingresa tus credenciales nuevamente.',
      );
    };

    window.addEventListener('auth:session-expired', handleSessionExpired);

    return () => {
      active = false;
      window.removeEventListener('auth:session-expired', handleSessionExpired);
    };
  }, []);

  // Iniciar sesión.
  const login = async (email: string, password: string) => {
    const authenticatedUser = await authService.login(email, password);
    setUser(authenticatedUser);
    setSessionNotice(null);
  };

  // Cerrar sesión.
  const logout = async () => {
    try {
      await authService.logout();
    } finally {
      setUser(null);
      setSessionNotice(null);
    }
  };

  // Helpers de comprobación de roles
  const hasRole = useCallback(
    (role: RoleCode): boolean => {
      if (!user || !user.roles) return false;
      return user.roles.includes(role);
    },
    [user],
  );

  const hasAnyRole = useCallback(
    (roles: RoleCode[]): boolean => {
      if (!user || !user.roles) return false;
      return roles.some((role) => user.roles.includes(role));
    },
    [user],
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        sessionNotice,
        login,
        logout,
        hasRole,
        hasAnyRole,
        clearSessionNotice,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
