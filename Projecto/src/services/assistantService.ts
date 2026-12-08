import axios from 'axios';
import api from './api';
import type {
  AIConversation,
  AIConversationDetail,
  AIMessage,
  AssistantAvailability,
} from '../types/ai';

interface ResourceResponse<T> {
  data: T;
}

interface ChatResponse {
  conversation: AIConversation;
  messages: AIMessage[];
}

function assistantErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const body = error.response?.data;
    const code = body?.error?.code;

    if (code === 'assistant_disabled') {
      return 'El asistente está deshabilitado.';
    }
    if (code === 'provider_not_configured') {
      return 'El proveedor de IA no está configurado. Contacta al administrador.';
    }
    if (code === 'provider_unsupported') {
      return 'El proveedor de IA configurado no está disponible. Contacta al administrador.';
    }
    if (code === 'assistant_request_in_progress') {
      return 'Ya hay una solicitud del asistente en curso. Espera a que termine.';
    }
    if (
      code === 'provider_rate_limited'
      || code === 'assistant_capacity_reached'
      || error.response?.status === 429
    ) {
      return 'Se alcanzó el límite temporal de mensajes o el servicio está ocupado. Espera un minuto e inténtalo de nuevo.';
    }
    if (
      code === 'provider_connection_failed'
      || code === 'provider_timeout'
      || code === 'provider_unavailable'
    ) {
      return 'No fue posible conectar con el servicio de IA. Inténtalo más tarde.';
    }
    if (code === 'provider_payment_required') {
      return 'El proveedor no pudo procesar la solicitud. Contacta al administrador.';
    }
    if (code === 'provider_authentication_failed') {
      return 'No se pudo validar la configuración del proveedor de IA. Contacta al administrador.';
    }
    if (code === 'provider_configuration_invalid') {
      return 'La configuración del proveedor de IA no es válida. Contacta al administrador.';
    }
    if (code === 'provider_invalid_response') {
      return 'El proveedor devolvió una respuesta no válida. Inténtalo más tarde.';
    }
    if (code === 'assistant_concurrency_control_unavailable') {
      return 'El asistente no está disponible temporalmente.';
    }
    if (typeof body?.error?.message === 'string') {
      return body.error.message;
    }
    if (typeof body?.message === 'string') {
      return body.message;
    }
    if (!error.response) {
      return 'No fue posible comunicarse con el backend de ResearchFlow.';
    }
  }

  if (error instanceof Error) return error.message;
  return 'Ocurrió un error inesperado al utilizar el asistente.';
}

export const assistantService = {
  async getStatus(): Promise<AssistantAvailability> {
    const response = await api.get<ResourceResponse<AssistantAvailability>>(
      '/api/assistant/status',
    );
    return response.data.data;
  },

  async getConversations(): Promise<AIConversation[]> {
    const response = await api.get<ResourceResponse<AIConversation[]>>(
      '/api/assistant/conversations',
    );
    return response.data.data;
  },

  async createConversation(title?: string): Promise<AIConversation> {
    const response = await api.post<ResourceResponse<AIConversation>>(
      '/api/assistant/conversations',
      title ? { title } : {},
    );
    return response.data.data;
  },

  async getConversation(conversationId: string): Promise<AIConversationDetail> {
    const response = await api.get<ResourceResponse<AIConversationDetail>>(
      `/api/assistant/conversations/${conversationId}`,
    );
    return response.data.data;
  },

  async deleteConversation(conversationId: string): Promise<void> {
    await api.delete(`/api/assistant/conversations/${conversationId}`);
  },

  async sendMessage(
    message: string,
    conversationId?: string,
  ): Promise<ChatResponse> {
    try {
      const response = await api.post<ResourceResponse<ChatResponse>>(
        '/api/assistant/chat',
        { message, conversation_id: conversationId },
      );
      return response.data.data;
    } catch (error) {
      throw new Error(assistantErrorMessage(error), { cause: error });
    }
  },
};

export function getAssistantErrorMessage(error: unknown): string {
  return assistantErrorMessage(error);
}
