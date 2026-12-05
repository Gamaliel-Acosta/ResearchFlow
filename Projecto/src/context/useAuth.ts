import { useContext } from 'react';
import { AuthContext, type AuthContextType } from './AuthContextCore';

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error('useAuth debe utilizarse dentro de un AuthProvider.');
  }

  return context;
}

export type { AuthContextType };
