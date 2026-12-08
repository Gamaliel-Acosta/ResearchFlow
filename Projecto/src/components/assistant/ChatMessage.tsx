import type { AIMessage } from '../../types/ai';
import ReactMarkdown from 'react-markdown';

interface ChatMessageProps {
  message: AIMessage;
  userInitial: string;
}

export default function ChatMessage({ message, userInitial }: ChatMessageProps) {
  const isUser = message.role === 'user';
  const sources = message.metadata?.sources ?? [];

  return (
    <div className={`message-row ${message.role}${message.failed ? ' failed' : ''}`}>
      <div className={`avatar-badge ${message.role}`} aria-hidden="true">
        {isUser ? userInitial : 'RF'}
      </div>
      <div className="message-bubble">
        <div className="message-content">
          {isUser
            ? message.content
            : <ReactMarkdown skipHtml>{message.content}</ReactMarkdown>}
        </div>
        {message.failed && (
          <small className="message-delivery-error">La respuesta no se guardó en el historial del servidor.</small>
        )}
        {message.metadata?.finish_reason === 'length' && (
          <small className="message-limit-warning">
            Se alcanzó el límite de salida; la respuesta podría estar incompleta.
          </small>
        )}
        {sources.length > 0 && (
          <div className="citations-box">
            <strong>Registros autorizados consultados:</strong>
            {sources.map((source, index) => (
              <span className="citation-chip" key={`${source.type}-${source.id ?? index}`}>
                {source.title}
              </span>
            ))}
          </div>
        )}
        {message.created_at && (
          <time className="message-time">
            {new Date(message.created_at).toLocaleString('es-MX', {
              dateStyle: 'short',
              timeStyle: 'short',
            })}
          </time>
        )}
      </div>
    </div>
  );
}
