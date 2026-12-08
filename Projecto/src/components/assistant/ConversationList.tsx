import type { AIConversation } from '../../types/ai';

interface ConversationListProps {
  conversations: AIConversation[];
  activeConversationId: string | null;
  disabled: boolean;
  onCreate: () => void;
  onSelect: (id: string) => void;
  onDelete: (id: string) => void;
}

export default function ConversationList({
  conversations,
  activeConversationId,
  disabled,
  onCreate,
  onSelect,
  onDelete,
}: ConversationListProps) {
  return (
    <aside className="conversation-sidebar" aria-label="Historial de conversaciones">
      <div className="conversation-sidebar-heading">
        <h2>Conversaciones</h2>
        <button type="button" className="btn-action" onClick={onCreate}>
          Nueva
        </button>
      </div>
      {conversations.length === 0 ? (
        <p className="conversation-list-empty">Aún no tienes conversaciones guardadas.</p>
      ) : (
        <ul className="conversation-list">
          {conversations.map((conversation) => (
            <li key={conversation.id}>
              <button
                type="button"
                className={`conversation-select${conversation.id === activeConversationId ? ' active' : ''}`}
                onClick={() => onSelect(conversation.id)}
                disabled={disabled}
              >
                <strong>{conversation.title || 'Nueva conversación'}</strong>
                <small>
                  {conversation.updated_at
                    ? new Date(conversation.updated_at).toLocaleDateString('es-MX')
                    : 'Sin mensajes'}
                </small>
              </button>
              <button
                type="button"
                className="conversation-delete"
                aria-label={`Eliminar ${conversation.title || 'conversación'}`}
                title="Eliminar conversación"
                onClick={() => onDelete(conversation.id)}
                disabled={disabled}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
    </aside>
  );
}
