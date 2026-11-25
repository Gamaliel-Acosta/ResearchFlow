import axios from 'axios';

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL?.replace(/\/$/, '') || 'http://localhost:8000';

const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  withXSRFToken: true,
  headers: {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  },
});

// Interceptor para manejar expiración de sesión y respuestas de error globales
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (axios.isAxiosError(error) && error.response) {
      const { status, config } = error.response;

      // Si recibimos 401 y no es la petición de login, emitir evento de expiración de sesión
      const isLoginRequest = config?.url?.includes('/api/login');
      if (status === 401 && !isLoginRequest && typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('auth:session-expired', {
            detail: {
              message: 'Tu sesión ha expirado o fue revocada por el servidor. Inicia sesión nuevamente.',
            },
          }),
        );
      }
    }

    return Promise.reject(error);
  },
);

export default api;
