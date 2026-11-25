import axios from 'axios';
import { API_BASE_URL } from '../services/api';

export function getApiErrorMessage(
  err: unknown,
  fallbackMessage = 'Ocurrió un error inesperado al procesar la solicitud.',
): string {
  if (axios.isAxiosError(err)) {
    if (!err.response) {
      return `Error de conexión: No fue posible comunicarse con el backend (${API_BASE_URL}). La operación institucional NO fue procesada.`;
    }

    const { status, data } = err.response;

    if (status === 401) {
      return 'Tu sesión ha expirado o no es válida. Inicia sesión nuevamente.';
    }

    if (status === 403) {
      return (
        data?.message ||
        'Acceso denegado (403): No cuentas con los permisos institucionales requeridos.'
      );
    }

    if (status === 404) {
      return (
        data?.message ||
        'Recurso no encontrado (404): El endpoint solicitado no está implementado o el recurso no existe en el backend.'
      );
    }

    if (status === 422) {
      if (data?.errors && typeof data.errors === 'object') {
        const firstErrorMessages = Object.values(data.errors)
          .flat()
          .filter(Boolean);
        if (firstErrorMessages.length > 0) {
          return `Error de validación (422): ${firstErrorMessages.join(' ')}`;
        }
      }
      return data?.message || 'Error de validación en los datos proporcionados.';
    }

    if (status >= 500) {
      return `Error del servidor (${status}): La operación no pudo completarse en el backend.`;
    }

    if (data?.message) {
      return data.message;
    }
  }

  if (err instanceof Error) {
    return err.message;
  }

  return fallbackMessage;
}
