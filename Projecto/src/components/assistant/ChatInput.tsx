import { useState, type FormEvent } from 'react';

interface ChatInputProps {
  disabled: boolean;
  busy: boolean;
  maxLength: number;
  onSend: (message: string) => void;
}

export default function ChatInput({
  disabled,
  busy,
  maxLength,
  onSend,
}: ChatInputProps) {
  const [message, setMessage] = useState('');

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = message.trim();
    if (!trimmed || disabled || busy) return;
    onSend(trimmed);
    setMessage('');
  };

  return (
    <form className="chat-input-area" onSubmit={submit}>
      <label className="chat-input-label" htmlFor="assistant-message">
        Mensaje
      </label>
      <div className="input-box-row">
        <textarea
          id="assistant-message"
          placeholder={disabled
            ? 'El asistente no está disponible hasta configurar el proveedor en el backend.'
            : 'Escribe una consulta sobre tus registros autorizados...'}
          value={message}
          maxLength={maxLength}
          rows={2}
          onChange={(event) => setMessage(event.target.value)}
          disabled={disabled || busy}
        />
        <button
          type="submit"
          className="btn-action primary-submit"
          disabled={disabled || busy || !message.trim()}
        >
          {busy ? 'Enviando…' : 'Enviar'}
        </button>
      </div>
      <small className="chat-input-help">
        {message.length}/{maxLength} caracteres. No envíes contraseñas ni datos sensibles.
      </small>
    </form>
  );
}
