import api from './api';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  roles: string[];
}

interface AuthResponse {
  message?: string;
  user: AuthUser;
}

export const authService = {
  async login(email: string, password: string): Promise<AuthUser> {
    // Obtener la cookie CSRF de Laravel Sanctum.
    await api.get('/sanctum/csrf-cookie');

    // Enviar las credenciales.
    const response = await api.post<AuthResponse>('/api/login', {
      email,
      password,
    });

    return response.data.user;
  },

  async logout(): Promise<void> {
    await api.post('/api/logout');
  },

  async me(): Promise<AuthUser> {
    const response = await api.get<AuthResponse>('/api/me');

    return response.data.user;
  },
};
