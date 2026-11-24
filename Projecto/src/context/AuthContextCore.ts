import { createContext } from 'react';
import type { AuthUser, RoleCode } from '../types/auth';

export interface AuthContextType {
  user: AuthUser | null;
  loading: boolean;
  sessionNotice: string | null;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  hasRole: (role: RoleCode) => boolean;
  hasAnyRole: (roles: RoleCode[]) => boolean;
  clearSessionNotice: () => void;
}

export const AuthContext = createContext<AuthContextType | undefined>(undefined);
