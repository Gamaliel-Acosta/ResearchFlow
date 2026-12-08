import { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import { assistantService, getAssistantErrorMessage } from '../services/assistantService';
import type {
  AIConversation,
  AIMessage,
  AssistantAvailability,
  AssistantStatus,
} from '../types/ai';

interface AssistantState {
  availability: AssistantAvailability | null;
  status: AssistantStatus;
  conversations: AIConversation[];
  activeConversationId: string | null;
  messages: AIMessage[];
  loading: boolean;
  sending: boolean;
  error: string;
}

const initialState: AssistantState = {
  availability: null,
  status: 'disabled',
  conversations: [],
  activeConversationId: null,
  messages: [],
  loading: true,
  sending: false,
  error: '',
};

export function useAssistant() {
  const [state, setState] = useState(initialState);

  const refresh = useCallback(async () => {
    setState((current) => ({ ...current, loading: true, error: '' }));
    try {
      const [availability, conversations] = await Promise.all([
        assistantService.getStatus(),
        assistantService.getConversations(),
      ]);
      setState((current) => ({
        ...current,
        availability,
        status: availability.status,
        conversations,
        loading: false,
      }));
    } catch (error) {
      setState((current) => ({
        ...current,
        loading: false,
        error: getAssistantErrorMessage(error),
      }));
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const selectConversation = useCallback(async (conversationId: string) => {
    setState((current) => ({ ...current, loading: true, error: '' }));
    try {
      const conversation = await assistantService.getConversation(conversationId);
      setState((current) => ({
        ...current,
        activeConversationId: conversation.id,
        messages: conversation.messages,
        loading: false,
      }));
    } catch (error) {
      setState((current) => ({
        ...current,
        loading: false,
        error: getAssistantErrorMessage(error),
      }));
    }
  }, []);

  const createConversation = useCallback(async () => {
    try {
      const conversation = await assistantService.createConversation();
      setState((current) => ({
        ...current,
        conversations: [conversation, ...current.conversations],
        activeConversationId: conversation.id,
        messages: [],
        error: '',
      }));
    } catch (error) {
      setState((current) => ({
        ...current,
        error: getAssistantErrorMessage(error),
      }));
    }
  }, []);

  const deleteConversation = useCallback(async (conversationId: string) => {
    try {
      await assistantService.deleteConversation(conversationId);
      setState((current) => ({
        ...current,
        conversations: current.conversations.filter((item) => item.id !== conversationId),
        activeConversationId: current.activeConversationId === conversationId
          ? null
          : current.activeConversationId,
        messages: current.activeConversationId === conversationId ? [] : current.messages,
        error: '',
      }));
    } catch (error) {
      setState((current) => ({
        ...current,
        error: getAssistantErrorMessage(error),
      }));
    }
  }, []);

  const sendMessage = useCallback(async (rawMessage: string) => {
    const content = rawMessage.trim();
    if (!content || state.sending) return;

    const temporaryId = `pending-${Date.now()}`;
    setState((current) => ({
      ...current,
      sending: true,
      error: '',
      messages: [
        ...current.messages,
        {
          id: temporaryId,
          role: 'user',
          content,
          created_at: new Date().toISOString(),
        },
      ],
    }));

    try {
      const result = await assistantService.sendMessage(content, state.activeConversationId ?? undefined);
      setState((current) => {
        const messages = current.messages.filter((message) => message.id !== temporaryId);
        const updatedConversation: AIConversation = result.conversation;
        return {
          ...current,
          status: 'configured',
          conversations: [
            updatedConversation,
            ...current.conversations.filter((item) => item.id !== updatedConversation.id),
          ],
          activeConversationId: updatedConversation.id,
          messages: [...messages, ...result.messages],
          sending: false,
        };
      });
    } catch (error) {
      const cause = error instanceof Error ? error.cause : undefined;
      const requestError = axios.isAxiosError(cause) ? cause : null;
      const code = requestError?.response?.data?.error?.code;
      const status = code === 'assistant_disabled'
        ? 'disabled'
        : code === 'provider_unsupported'
          ? 'provider_unsupported'
          : typeof code === 'string' && code.startsWith('provider_') && requestError?.response?.status === 503
            ? 'not_configured'
            : requestError?.response?.status === 502
            ? 'connection_error'
            : state.status;
      setState((current) => ({
        ...current,
        status,
        sending: false,
        error: getAssistantErrorMessage(error),
        messages: current.messages.map((message) =>
          message.id === temporaryId ? { ...message, failed: true } : message,
        ),
      }));
    }
  }, [state.activeConversationId, state.sending, state.status]);

  return {
    ...state,
    refresh,
    selectConversation,
    createConversation,
    deleteConversation,
    sendMessage,
  };
}
