import { useEffect, useState } from 'react';
import axios from 'axios';
import { evaluationService } from '../../services/evaluationService';
import { type PublishedFeedback } from '../../types/evaluations';
import { type Proposal } from '../../types/proposals';
import { getApiErrorMessage } from '../../utils/apiErrors';
import './ResearcherFeedbackView.css';

const FEEDBACK_PENDING_MESSAGE =
  'La retroalimentación estará disponible después de la decisión del coordinador.';

interface ResearcherFeedbackViewProps {
  proposal: Proposal;
}

export default function ResearcherFeedbackView({ proposal }: ResearcherFeedbackViewProps) {
  const [feedback, setFeedback] = useState<PublishedFeedback | null>(null);
  const [loading, setLoading] = useState(true);
  const [isPendingDecision, setIsPendingDecision] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    let active = true;

    const fetchFeedback = async () => {
      setLoading(true);
      setIsPendingDecision(false);
      setErrorMessage('');

      try {
        const data = await evaluationService.getProposalFeedback(proposal.id);
        if (active) {
          setFeedback(data);
        }
      } catch (err: unknown) {
        if (!active) return;

        const responseMessage =
          axios.isAxiosError(err) && typeof err.response?.data?.message === 'string'
            ? err.response.data.message
            : '';

        if (
          axios.isAxiosError(err) &&
          err.response?.status === 403 &&
          responseMessage === FEEDBACK_PENDING_MESSAGE
        ) {
          setIsPendingDecision(true);
        } else {
          setErrorMessage(
            getApiErrorMessage(
              err,
              'No fue posible consultar la retroalimentación de la propuesta.',
            ),
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    void fetchFeedback();

    return () => {
      active = false;
    };
  }, [proposal.id]);

  if (loading) {
    return (
      <div className="feedback-loading-card">
        <div className="feedback-spinner" />
        <p>Consultando retroalimentación institucional del backend...</p>
      </div>
    );
  }

  // Caso: Antes de la decisión del coordinador (HTTP 403)
  if (isPendingDecision) {
    return (
      <div className="feedback-pending-card" role="status">
        <div className="pending-icon">⏳</div>
        <div className="pending-copy">
          <strong>Evaluación en Proceso</strong>
          <p>
            Las evaluaciones se encuentran en revisión. La retroalimentación estará disponible
            después de la decisión del coordinador.
          </p>
        </div>
      </div>
    );
  }

  // Caso: Error HTTP distinto a 403
  if (errorMessage) {
    return (
      <div className="feedback-error-card" role="alert">
        <strong>No disponible:</strong>
        <p>{errorMessage}</p>
      </div>
    );
  }

  if (!feedback) {
    return (
      <div className="feedback-empty-card">
        <p>No se encontró información de retroalimentación disponible para esta propuesta.</p>
      </div>
    );
  }

  const coordinatorDecision = feedback.decision || feedback.coordinator_decision;
  const evaluationsList = feedback.evaluations || [];

  return (
    <div className="researcher-feedback-container">
      <div className="feedback-header">
        <h4>Dictamen y Retroalimentación Institucional Publicada</h4>
        {feedback.published_at && (
          <span className="published-date">
            Publicado el: {new Date(feedback.published_at).toLocaleDateString('es-MX')}
          </span>
        )}
      </div>

      {/* Resolución del Coordinador */}
      {coordinatorDecision && (
        <div className="coordinator-decision-display">
          <div className="coord-header-row">
            <span className="coord-label">Resolución Institucional:</span>
            <span className={`decision-pill ${coordinatorDecision.decision}`}>
              {coordinatorDecision.decision === 'favorable'
                ? 'Favorable (Aprobada)'
                : coordinatorDecision.decision === 'requires_changes'
                ? 'Requiere Ajustes'
                : 'Desfavorable (Rechazada)'}
            </span>
          </div>
          <div className="coord-obs-box">
            <strong>Observaciones y dictamen del Comité:</strong>
            <p>{coordinatorDecision.observations}</p>
          </div>
        </div>
      )}

      {/* Evaluaciones Técnicas Publicadas (Anónimas para el Investigador) */}
      <div className="published-evals-list">
        <span className="evals-list-label">
          Observaciones Técnicas de los Evaluadores (Anónimas):
        </span>

        {evaluationsList.length === 0 ? (
          <p className="no-evals-text">No hay observaciones técnicas adicionales publicadas.</p>
        ) : (
          evaluationsList.map((ev, index) => (
            <div key={index} className="published-eval-card">
              <div className="published-eval-top">
                <span className="eval-anon-title">Evaluación Técnica #{index + 1}</span>
                <span className={`verdict-pill ${ev.verdict}`}>
                  {ev.verdict === 'favorable'
                    ? 'Favorable'
                    : ev.verdict === 'requires_changes'
                    ? 'Requiere Ajustes'
                    : 'Desfavorable'}
                </span>
              </div>

              {ev.calculated_score !== undefined && (
                <div className="published-score-row">
                  <span>Calificación Ponderada:</span>
                  <strong>{ev.calculated_score} / 100.00 pts</strong>
                </div>
              )}

              {ev.general_comments && (
                <div className="published-general-comments">
                  <strong>Comentarios Generales:</strong>
                  <p>{ev.general_comments}</p>
                </div>
              )}

              {ev.responses && ev.responses.length > 0 && (
                <div className="published-criteria-block">
                  <span className="block-title">Observaciones por Criterio:</span>
                  <div className="published-criteria-grid">
                    {ev.responses.map((r, rIdx) => (
                      <div key={rIdx} className="published-criterion-item">
                        <div className="criterion-mini-header">
                          <strong>                          {r.criterion?.name || r.criterion_name || `Criterio #${rIdx + 1}`}</strong>
                          <span>Puntuación: {r.score} / 4</span>
                        </div>
                        {r.observations ? (
                          <p className="criterion-mini-obs">{r.observations}</p>
                        ) : (
                          <span className="no-obs-hint">Sin observaciones adicionales.</span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
