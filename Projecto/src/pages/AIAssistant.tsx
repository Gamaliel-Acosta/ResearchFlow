import { useState, useRef, useEffect } from 'react';
import { useAuth } from '../context/useAuth';
import './AIAssistant.css';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  sources?: string[];
  timestamp: string;
}

const initialKnowledge: { keywords: string[]; answer: string; sources: string[] }[] = [
  {
    keywords: ['17 defectos', 'auditoria', 'defectos de referencia', 'ground truth'],
    answer:
      'La auditoría manual de referencia catalogó 17 defectos de trazabilidad y consistencia en los requerimientos de proyectos. De ellos, la estrategia de razonamiento estructurado detectó 16 de los 17 (Recall del 94.12%), reduciendo la tasa de alucinación al 5.88%.',
    sources: ['Documento Base de Auditoría SPM', 'Matriz de Métricas Comparativas 2026'],
  },
  {
    keywords: ['rúbrica', 'criterios de evaluacion', 'puntaje', 'evaluar', '80'],
    answer:
      'La rúbrica técnica oficial evalúa cuatro dimensiones de 0 a 25 puntos cada una: 1) Metodología y rigor científico, 2) Viabilidad técnica y cronograma, 3) Relevancia e impacto académico, y 4) Coherencia presupuestal. Se requiere un puntaje total ≥ 80 para aprobación directa institucional.',
    sources: ['Reglamento de Convocatoria Institucional Art. 14', 'Manual de Pares Evaluadores'],
  },
  {
    keywords: ['hito 2', 'entregable', 'evidencias', 'estudiante'],
    answer:
      'El Hito 2 corresponde a la "Implementación de la estrategia de razonamiento estructurado (RAG)". Los estudiantes adscritos deben registrar código fuente en repositorio autorizado y una matriz de verificación técnica antes de su fecha límite.',
    sources: ['Cronograma de Proyecto PRJ-2026-01', 'Especificación de Entregables Técnicos'],
  },
  {
    keywords: ['sanctum', 'seguridad', 'sesion', 'cookie', 'csrf'],
    answer:
      'La arquitectura de seguridad de ResearchFlow opera mediante sesiones de cookies HTTP con Laravel Sanctum y tokens XSRF. El middleware session.version invalida sesiones concurrentes si el usuario es desactivado o sus roles son reasignados por un administrador.',
    sources: ['Documento de Arquitectura de Seguridad RBAC', 'Especificación API REST v1.2'],
  },
];

const samplePrompts = [
  '¿Cuáles son los 17 defectos de auditoría de referencia?',
  '¿Cuáles son los criterios de la rúbrica de evaluación?',
  '¿Qué evidencias requiere el Hito 2 para estudiantes?',
  '¿Cómo se valida la seguridad de sesiones con Laravel Sanctum?',
];

export default function AIAssistant() {
  const { user } = useAuth();
  const [query, setQuery] = useState('');
  const [isThinking, setIsThinking] = useState(false);
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 'msg-init',
      role: 'assistant',
      content:
        'Hola. Soy el Asistente de Investigación y Auditoría de ResearchFlow. Mis respuestas se fundamentan exclusivamente en documentos autorizados y normativas técnicas de proyectos.',
      sources: ['Repositorio Institucional SPM', 'Base de Normativa 2026'],
      timestamp: '10:00 AM',
    },
  ]);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isThinking]);

  const messageCounterRef = useRef(1);

  const processQuery = (inputText: string) => {
    const trimmed = inputText.trim();
    if (!trimmed || isThinking) return;

    const currentCounter = messageCounterRef.current++;
    const userMessage: Message = {
      id: `usr-${currentCounter}`,
      role: 'user',
      content: trimmed,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages((prev) => [...prev, userMessage]);
    setQuery('');
    setIsThinking(true);

    setTimeout(() => {
      const lower = trimmed.toLowerCase();
      const matched = initialKnowledge.find((item) =>
        item.keywords.some((kw) => lower.includes(kw)),
      );

      let responseContent: string;
      let responseSources: string[];

      if (matched) {
        responseContent = matched.answer;
        responseSources = matched.sources;
      } else {
        responseContent =
          'No se encontró evidencia autorizada suficiente en el repositorio de documentos del proyecto para responder con certeza sobre este aspecto. De acuerdo con el protocolo de gobernanza SPM, las afirmaciones no sustentadas son clasificadas como TBD o sujetas a validación por un revisor humano.';
        responseSources = [];
      }

      const aiMessage: Message = {
        id: `ai-${messageCounterRef.current++}`,
        role: 'assistant',
        content: responseContent,
        sources: responseSources,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };

      setMessages((prev) => [...prev, aiMessage]);
      setIsThinking(false);
    }, 700);
  };

  const handleClearChat = () => {
    setMessages([
      {
        id: 'msg-reset',
        role: 'assistant',
        content:
          'Conversación reiniciada. Puedes consultar sobre convocatorias, rúbricas de evaluación, hitos y evidencias técnicas autorizadas.',
        sources: ['Repositorio Institucional SPM'],
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
    ]);
  };

  return (
    <div className="assistant-container">
      <div className="assistant-header">
        <div>
          <span className="eyebrow">ASISTENTE CON GOBERNANZA RAG</span>
          <h1>Asistente Inteligente de Investigación</h1>
        </div>

        <button
          type="button"
          className="btn-action"
          onClick={handleClearChat}
          style={{ fontSize: '12px' }}
        >
          Limpiar conversación
        </button>
      </div>

      <div className="assistant-banner">
        <span>🛡️</span>
        <div>
          <strong>Gobernanza de IA estricta:</strong> Todas las consultas se verifican
          contra las especificaciones y normativas autorizadas. Si un dato no cuenta con respaldo
          documental explícito, se conserva como pendiente de validación (TBD).
        </div>
      </div>

      <div className="chat-card">
        <div className="chat-messages-area">
          {messages.map((msg) => (
            <div key={msg.id} className={`message-row ${msg.role}`}>
              <div className={`avatar-badge ${msg.role}`}>
                {msg.role === 'user' ? (user?.name?.charAt(0) || 'U') : 'RF'}
              </div>

              <div className="message-bubble">
                <div>{msg.content}</div>

                {msg.sources && msg.sources.length > 0 && (
                  <div className="citations-box">
                    <strong>Fuentes autorizadas:</strong>
                    {msg.sources.map((src, i) => (
                      <span key={i} className="citation-chip">
                        📄 {src}
                      </span>
                    ))}
                  </div>
                )}

                <div style={{ fontSize: '10px', color: '#94a3b8', marginTop: '6px', textAlign: 'right' }}>
                  {msg.timestamp}
                </div>
              </div>
            </div>
          ))}

          {isThinking && (
            <div className="message-row assistant">
              <div className="avatar-badge assistant">RF</div>
              <div className="message-bubble" style={{ color: '#64748b' }}>
                Consultando base de evidencias autorizadas...
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        <div className="chat-input-area">
          <div className="suggestion-chips">
            {samplePrompts.map((promptText, idx) => (
              <button
                key={idx}
                type="button"
                className="suggestion-btn"
                onClick={() => processQuery(promptText)}
              >
                {promptText}
              </button>
            ))}
          </div>

          <div className="input-box-row">
            <input
              type="text"
              placeholder="Haz una consulta sobre requisitos, convocatorias o hitos..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  processQuery(query);
                }
              }}
              disabled={isThinking}
            />
            <button
              type="button"
              className="btn-action primary-submit"
              onClick={() => processQuery(query)}
              disabled={isThinking || !query.trim()}
              style={{ padding: '0 20px', borderRadius: '8px' }}
            >
              Enviar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
