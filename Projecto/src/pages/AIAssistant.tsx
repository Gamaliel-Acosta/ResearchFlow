import { useState } from 'react';

interface Message {
  role: 'user' | 'assistant';
  content: string;
  sources?: string[];
}

export default function AIAssistant() {
  const [query, setQuery] = useState('');
  const [chat, setChat] = useState<Message[]>([]);

  const handleSend = () => {
    const trimmedQuery = query.trim();
    if (!trimmedQuery) return;

    const newUserMessage: Message = { role: 'user', content: trimmedQuery };
    setChat((prev) => [...prev, newUserMessage]);

    setTimeout(() => {
      setChat((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: 'No se encontró evidencia autorizada suficiente en los documentos del proyecto.',
          sources: [],
        },
      ]);
    }, 1000);

    setQuery('');
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      handleSend();
    }
  };

  return (
    <div>
      <h2>Asistente de Inteligencia Artificial</h2>
      <div style={{ border: '1px solid #ccc', height: '300px', overflowY: 'scroll', padding: '10px', marginBottom: '10px' }}>
        {chat.map((msg, idx) => (
          <div key={idx} style={{ textAlign: msg.role === 'user' ? 'right' : 'left', margin: '10px 0' }}>
            <strong>{msg.role === 'user' ? 'Tú' : 'IA'}: </strong>
            <span>{msg.content}</span>
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', gap: '10px' }}>
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={handleKeyDown}
          style={{ flexGrow: 1 }}
          placeholder="Escribe tu consulta..."
        />
        <button type="button" onClick={handleSend}>Consultar</button>
      </div>
    </div>
  );
}