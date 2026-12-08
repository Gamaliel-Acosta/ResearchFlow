export type AssistantStatus =
  | 'disabled'
  | 'not_configured'
  | 'configured'
  | 'provider_unsupported'
  | 'connection_error';

export type AIMessageRole = 'user' | 'assistant' | 'system';

export interface AIMessageSource {
  type: string;
  title: string;
  id: string | null;
}

export interface AIMessageMetadata {
  provider?: string;
  model?: string;
  finish_reason?: string | null;
  sources?: AIMessageSource[];
}

export interface AIMessage {
  id: string;
  role: AIMessageRole;
  content: string;
  metadata?: AIMessageMetadata | null;
  created_at?: string | null;
  failed?: boolean;
}

export interface AIConversation {
  id: string;
  title: string | null;
  provider: string | null;
  model: string | null;
  messages_count: number;
  created_at: string | null;
  updated_at: string | null;
}

export interface AIConversationDetail extends AIConversation {
  messages: AIMessage[];
}

export interface AssistantAvailability {
  status: Exclude<AssistantStatus, 'connection_error'>;
  enabled: boolean;
  provider: string;
  model: string | null;
  provider_configured: boolean;
  connectivity_checked: boolean;
  message: string;
}
