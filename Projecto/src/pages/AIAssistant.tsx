import { useEffect, useRef } from 'react';
import { useAuth } from '../context/useAuth';
import { useAssistant } from '../hooks/useAssistant';
import AssistantStatusBadge from '../components/assistant/AssistantStatusBadge';
import ChatInput from '../components/assistant/ChatInput';
import ChatMessage from '../components/assistant/ChatMessage';
import ConversationList from '../components/assistant/ConversationList';
import './AIAssistant.css';

const MAX_MESSAGE_LENGTH = 4000;

export default function AIAssistant() {
  const { user } = useAuth();
  const assistant = useAssistant();
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const canSend = assistant.availability?.status === 'configured'
    && ['configured', 'connection_error'].includes(assistant.status);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [assistant.messages, assistant.sending]);

  const detail = assistant.availability
    ? [
      `Proveedor: ${assistant.availability.provider}`,
      assistant.availability.model ? `Modelo: ${assistant.availability.model}` : null,
      `Configuración ${assistant.availability.provider_configured ? 'lista' : 'pendiente'}`,
      assistant.availability.connectivity_checked ? 'Conectividad comprobada' : 'Conectividad no comprobada',
    ].filter(Boolean).join(' · ')
    : undefined;

  return (
    <div className="assistant-container">
      <div className="assistant-header">
        <div>
          <span className="eyebrow">ASISTENTE DE INVESTIGACIÓN</span>
          <h1>Asistente de ResearchFlow</h1>
        </div>
        <AssistantStatusBadge status={assistant.status} detail={detail} />
      </div>

      <div className="assistant-banner">
        <span aria-hidden="true">🛡️</span>
        <div>
          <strong>Acceso controlado:</strong> el contexto se recupera en el servidor según tus
          permisos vigentes. El asistente no puede realizar acciones académicas ni acceder a datos
          fuera de tu alcance.
        </div>
      </div>

      {assistant.error && (
        <div className="assistant-error" role="alert">
          <span>{assistant.error}</span>
          <button type="button" onClick={() => void assistant.refresh()}>
            Reintentar
          </button>
        </div>
      )}

      <div className="assistant-workspace">
        <ConversationList
          conversations={assistant.conversations}
          activeConversationId={assistant.activeConversationId}
          disabled={assistant.loading || assistant.sending}
          onCreate={() => void assistant.createConversation()}
          onSelect={(id) => void assistant.selectConversation(id)}
          onDelete={(id) => void assistant.deleteConversation(id)}
        />

        <section className="chat-card" aria-label="Chat con el asistente">
          <div className="chat-messages-area" aria-live="polite">
            {assistant.loading ? (
              <p className="assistant-empty-state">Cargando conversación...</p>
            ) : assistant.messages.length === 0 ? (
              <div className="assistant-empty-state">
                <strong>
                  {canSend ? '¿En qué puedo ayudarte?' : 'El asistente aún no está disponible'}
                </strong>
                <p>
                  {canSend
                    ? 'Escribe una consulta. Solo se utilizarán registros de ResearchFlow a los que tienes acceso.'
                    : 'Las conversaciones se pueden consultar, pero no se enviarán mensajes hasta que el administrador habilite y configure el proveedor.'}
                </p>
              </div>
            ) : (
              assistant.messages.map((message) => (
                <ChatMessage
                  key={message.id}
                  message={message}
                  userInitial={user?.name?.charAt(0) || 'U'}
                />
              ))
            )}

            {assistant.sending && (
              <div className="assistant-processing" role="status">
                Procesando la consulta...
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          <ChatInput
            disabled={!canSend || assistant.loading}
            busy={assistant.sending}
            maxLength={MAX_MESSAGE_LENGTH}
            onSend={(message) => void assistant.sendMessage(message)}
          />
        </section>
      </div>
    </div>
  );
}
