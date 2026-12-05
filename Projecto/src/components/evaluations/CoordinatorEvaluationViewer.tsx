import { useEffect, useState } from 'react';
import { evaluationService } from '../../services/evaluationService';
import {
  type CoordinatorDecision,
  type CoordinatorDecisionVerdict,
  type Evaluation,
  type EvaluationAssignment,
} from '../../types/evaluations';
import { type Proposal } from '../../types/proposals';
import type { ProjectActivationReadiness } from '../../types/projects';
import { getApiErrorMessage } from '../../utils/apiErrors';
import './CoordinatorEvaluationViewer.css';

interface CoordinatorEvaluationViewerProps {
  proposals: Proposal[];
  onRefresh: () => void;
}

export default function CoordinatorEvaluationViewer({
  proposals,
  onRefresh,
}: CoordinatorEvaluationViewerProps) {
  const [selectedProposalId, setSelectedProposalId] = useState(proposals[0]?.id || '');
  const selectedProposal =
    proposals.find((proposal) => proposal.id === selectedProposalId) || proposals[0] || null;

  // Evaluaciones y decisiones de la propuesta seleccionada
  const [evaluations, setEvaluations] = useState<Evaluation[]>([]);
  const [decisions, setDecisions] = useState<CoordinatorDecision[]>([]);
  const [assignments, setAssignments] = useState<EvaluationAssignment[]>([]);
  const [activationReadiness, setActivationReadiness] =
    useState<ProjectActivationReadiness | null>(null);
  const [readinessProposalId, setReadinessProposalId] = useState('');
  const [isActivating, setIsActivating] = useState(false);
  const [loadingData, setLoadingData] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  );

  // Modal para Asignar Evaluadores
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [assignEvaluatorIds, setAssignEvaluatorIds] = useState('');
  const [isAssigning, setIsAssigning] = useState(false);

  // Modal para Cancelar Asignación
  const [cancellingAssignment, setCancellingAssignment] = useState<EvaluationAssignment | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [isCancelling, setIsCancelling] = useState(false);

  // Modal para Emitir Decisión
  const [showDecisionModal, setShowDecisionModal] = useState(false);
  const [decisionVerdict, setDecisionVerdict] = useState<CoordinatorDecisionVerdict>('favorable');
  const [decisionObservations, setDecisionObservations] = useState('');
  const [isSubmittingDecision, setIsSubmittingDecision] = useState(false);

  // Cargar evaluaciones, asignaciones y decisiones de la propuesta seleccionada
  useEffect(() => {
    if (!selectedProposal) return;

    let active = true;
    const loadProposalDetails = async () => {
      setLoadingData(true);
      setStatusMessage(null);
      setEvaluations([]);
      setDecisions([]);
      setAssignments([]);
      const revisionId = selectedProposal.activeRevisionId;
      if (!revisionId) {
        setStatusMessage({
          type: 'error',
          text: 'La propuesta no incluye el identificador de su revisión vigente.',
        });
        setLoadingData(false);
        return;
      }

      try {
        const [evalsRes, decisionsRes, asgsRes] = await Promise.allSettled([
          evaluationService.getRevisionEvaluations(selectedProposal.id, revisionId),
          evaluationService.getCoordinatorDecisions(selectedProposal.id, revisionId),
          evaluationService.getRevisionAssignments(selectedProposal.id, revisionId),
        ]);

        if (active) {
          const errors: string[] = [];
          if (evalsRes.status === 'fulfilled') {
            setEvaluations(evalsRes.value);
          } else {
            errors.push(
              getApiErrorMessage(
                evalsRes.reason,
                'No fue posible consultar las evaluaciones de esta revisión.',
              ),
            );
          }

          if (decisionsRes.status === 'fulfilled') {
            setDecisions(decisionsRes.value);
          } else {
            errors.push(
              getApiErrorMessage(
                decisionsRes.reason,
                'No fue posible consultar el historial de decisiones.',
              ),
            );
          }

          if (asgsRes.status === 'fulfilled') {
            setAssignments(asgsRes.value);
          } else {
            errors.push(
              getApiErrorMessage(
                asgsRes.reason,
                'No fue posible consultar las asignaciones de esta revisión.',
              ),
            );
          }

          if (errors.length > 0) setStatusMessage({ type: 'error', text: errors.join(' ') });
        }
      } catch (err) {
        if (active) {
          setStatusMessage({
            type: 'error',
            text: getApiErrorMessage(err, 'Error al obtener datos de coordinación.'),
          });
        }
      } finally {
        if (active) setLoadingData(false);
      }
    };

    void loadProposalDetails();

    return () => {
      active = false;
    };
  }, [selectedProposal]);

  const activationProposalId = selectedProposal?.id ?? '';
  useEffect(() => {
    if (!activationProposalId) return;
    let active = true;
    evaluationService.getActivationReadiness(activationProposalId)
      .then((readiness) => {
        if (active) {
          setActivationReadiness(readiness);
          setReadinessProposalId(activationProposalId);
        }
      })
      .catch((err: unknown) => {
        if (active) {
          setStatusMessage({
            type: 'error',
            text: getApiErrorMessage(err, 'No fue posible consultar el estado BR-01 en el servidor.'),
          });
        }
      });

    return () => {
      active = false;
    };
  }, [activationProposalId]);

  const activeRevisionId = selectedProposal?.activeRevisionId || '';

  // Manejador: Asignar Evaluadores
  const handleAssignEvaluators = async () => {
    if (!selectedProposal || !activeRevisionId) return;

    // Procesar lista de evaluadores (separados por coma o salto de línea)
    const list = assignEvaluatorIds
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    // Validación institucional: asignar al menos dos evaluadores distintos
    const distinctSet = new Set(list);
    if (distinctSet.size < 2) {
      alert(
        'Debes asignar al menos dos evaluadores distintos usando sus UUID.',
      );
      return;
    }

    setIsAssigning(true);
    setStatusMessage(null);

    try {
      const created = await evaluationService.assignEvaluators(
        selectedProposal.id,
        activeRevisionId,
        Array.from(distinctSet),
      );
      setStatusMessage({
        type: 'success',
        text: `Se registraron ${created.length} asignaciones de evaluadores en el servidor.`,
      });
      setShowAssignModal(false);
      setAssignEvaluatorIds('');
      onRefresh();
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: getApiErrorMessage(
          err,
          'No fue posible registrar las asignaciones de evaluadores en el backend.',
        ),
      });
    } finally {
      setIsAssigning(false);
    }
  };

  // Manejador: Cancelar Asignación
  const handleCancelAssignment = async () => {
    if (!cancellingAssignment) return;

    setIsCancelling(true);
    setStatusMessage(null);

    try {
      await evaluationService.cancelAssignment(cancellingAssignment.id, cancelReason.trim());
      setStatusMessage({
        type: 'success',
        text: `La asignación ha sido cancelada formalmente en el servidor.`,
      });
      setCancellingAssignment(null);
      setCancelReason('');
      onRefresh();
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: getApiErrorMessage(
          err,
          'No fue posible cancelar la asignación en el servidor.',
        ),
      });
    } finally {
      setIsCancelling(false);
    }
  };

  // Manejador: Emitir Decisión Institucional
  const handleRecordDecision = async () => {
    if (!selectedProposal || !activeRevisionId) return;
    if (!decisionObservations.trim()) {
      alert('Debes ingresar la justificación formal y observaciones de la decisión.');
      return;
    }

    setIsSubmittingDecision(true);
    setStatusMessage(null);

    try {
      const recorded = await evaluationService.recordCoordinatorDecision(
        selectedProposal.id,
        activeRevisionId,
        {
          decision: decisionVerdict,
          observations: decisionObservations.trim(),
        },
      );
      setStatusMessage({
        type: 'success',
        text: `Decisión institucional (${recorded.decision.toUpperCase()}) registrada exitosamente en el servidor.`,
      });
      setShowDecisionModal(false);
      setDecisionObservations('');

      // Recargar decisiones
      const updatedDecisions = await evaluationService.getCoordinatorDecisions(
        selectedProposal.id,
        activeRevisionId,
      );
      setDecisions(updatedDecisions);
      setActivationReadiness(await evaluationService.getActivationReadiness(selectedProposal.id));
      setReadinessProposalId(selectedProposal.id);
      onRefresh();
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: getApiErrorMessage(
          err,
          'No fue posible registrar la decisión institucional en el backend.',
        ),
      });
    } finally {
      setIsSubmittingDecision(false);
    }
  };

  const currentReadiness =
    readinessProposalId === selectedProposal?.id ? activationReadiness : null;
  const favorableEvaluatorCount = currentReadiness?.favorable_evaluation_count ?? 0;
  const br01Ready = currentReadiness?.ready ?? false;

  const handleActivateProject = async () => {
    if (!selectedProposal || !br01Ready || currentReadiness?.already_activated) return;
    if (!window.confirm('¿Confirmas la activación del proyecto para esta propuesta?')) return;

    setIsActivating(true);
    setStatusMessage(null);
    try {
      const project = await evaluationService.activateProject(selectedProposal.id);
      setStatusMessage({
        type: 'success',
        text: `Proyecto ${project.code} activado y vinculado con la revisión aprobada.`,
      });
      setActivationReadiness(await evaluationService.getActivationReadiness(selectedProposal.id));
      setReadinessProposalId(selectedProposal.id);
      onRefresh();
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: getApiErrorMessage(err, 'El servidor rechazó la activación BR-01.'),
      });
    } finally {
      setIsActivating(false);
    }
  };

  return (
    <div className="coordinator-viewer-container">
      {/* Alertas */}
      {statusMessage && (
        <div className={`coordinator-alert ${statusMessage.type}`} role="alert">
          {statusMessage.type === 'success' ? '✓ ' : '⚠ '}
          {statusMessage.text}
        </div>
      )}

      {/* Selector de propuesta a supervisar */}
      <div className="proposal-select-toolbar">
        <div>
          <label htmlFor="coordinator-prop-select" className="prop-select-label">
            Propuesta bajo supervisión en tu ámbito:
          </label>
          <select
            id="coordinator-prop-select"
            className="prop-dropdown"
            value={selectedProposal?.id || ''}
            onChange={(e) => {
              const found = proposals.find((p) => p.id === e.target.value);
              setSelectedProposalId(found?.id || '');
            }}
          >
            {proposals.map((p) => (
              <option key={p.id} value={p.id}>
                {p.code}: {p.title.slice(0, 60)}... ({p.principalInvestigator?.name})
              </option>
            ))}
          </select>
        </div>

        <div className="coordinator-quick-actions">
          <button
            type="button"
            className="btn-coordinator-action primary"
            onClick={() => setShowAssignModal(true)}
            disabled={!selectedProposal}
          >
            + Asignar Evaluadores
          </button>

          <button
            type="button"
            className="btn-coordinator-action secondary"
            onClick={() => setShowDecisionModal(true)}
            disabled={!selectedProposal}
          >
            ⚖ Emitir Decisión Institucional
          </button>
        </div>
      </div>

      {selectedProposal && (
        <div className="coordinator-proposal-body">
          {/* Tarjeta de Información de la Propuesta */}
          <div className="coordinator-summary-box">
            <div className="summary-headline">
              <span className="prop-code-pill">{selectedProposal.code}</span>
              <h3>{selectedProposal.title}</h3>
            </div>
            <div className="prop-details-grid">
              <div>
                <span className="detail-label">Investigador Principal:</span>
                <strong>{selectedProposal.principalInvestigator.name}</strong> (
                {selectedProposal.principalInvestigator.email})
              </div>
              <div>
                <span className="detail-label">Área / Categoría:</span>
                <strong>{selectedProposal.researchArea || selectedProposal.category}</strong>
              </div>
              <div>
                <span className="detail-label">Revisión Vigente:</span>
                <strong>Revisión #{selectedProposal.activeRevisionNumber || 'vigente'}</strong>
              </div>
            </div>
          </div>

          {/* Panel de Validación de la Regla Institucional BR-01 */}
          <div
            className={`br01-validation-card ${br01Ready ? 'eligible' : 'ineligible'}`}
          >
            <div className="br01-header">
              <div className="br01-title-group">
                <span className="br01-tag">REGLA INSTITUCIONAL BR-01</span>
                <h4>Condiciones de Activación del Proyecto</h4>
              </div>
              <span
                className={`br01-status-badge ${br01Ready ? 'success' : 'pending'}`}
              >
                {!currentReadiness
                  ? 'Información de BR-01 no disponible'
                  : br01Ready
                    ? '✓ Cumple Requisitos BR-01'
                    : '⏳ Pendiente de Requisitos'}
              </span>
            </div>

            <p className="br01-description">
              <strong>BR-01:</strong> La activación de un proyecto requiere al menos dos
              evaluaciones favorables de evaluadores distintos sobre la misma revisión vigente y una
              decisión institucional favorable del coordinador.
            </p>

            <div className="br01-checklist">
              <div
                className={`check-item ${
                  favorableEvaluatorCount >= 2 ? 'checked' : 'unchecked'
                }`}
              >
                <span className="check-icon">
                  {favorableEvaluatorCount >= 2 ? '✓' : '✗'}
                </span>
                <span>
                  Al menos 2 evaluaciones favorables de evaluadores distintos (Registradas:{' '}
                  <strong>{favorableEvaluatorCount}</strong>).
                </span>
              </div>

              <div
                className={`check-item ${
                  currentReadiness?.coordinator_decision?.decision === 'favorable' ? 'checked' : 'unchecked'
                }`}
              >
                <span className="check-icon">
                  {currentReadiness?.coordinator_decision?.decision === 'favorable' ? '✓' : '✗'}
                </span>
                <span>
                  Decisión institucional favorable emitida por el Coordinador (Actual:{' '}
                  <strong>
                    {currentReadiness?.coordinator_decision
                      ? currentReadiness.coordinator_decision.decision.toUpperCase()
                      : 'Ninguna registrada'}
                  </strong>
                  ).
                </span>
              </div>
            </div>

            <div className="br01-action-row">
              <p role="status">
                {!currentReadiness
                  ? 'No se pudo determinar el estado de BR-01. Revisa los errores de acceso o conexión.'
                  : br01Ready
                    ? currentReadiness.already_activated
                      ? 'Este expediente ya tiene un proyecto vinculado.'
                      : 'El servidor confirma que se cumplen las condiciones BR-01.'
                    : 'Según los datos recibidos, todavía no cumple todas las condiciones de BR-01.'}
                {!currentReadiness?.already_activated && br01Ready && (
                  <button
                    type="button"
                    className="btn-confirm"
                    onClick={() => void handleActivateProject()}
                    disabled={isActivating}
                  >
                    {isActivating ? 'Activando…' : 'Activar proyecto'}
                  </button>
                )}
              </p>
            </div>
          </div>

          {/* Asignaciones de Evaluadores */}
          <div className="evaluations-comparison-section">
            <div className="section-header">
              <h4>
                Asignaciones de Evaluadores para la Revisión #
                {selectedProposal.activeRevisionNumber || 'vigente'}
              </h4>
              <small className="section-note">
                Control de asignaciones en curso y cancelaciones institucionales.
              </small>
            </div>

            {assignments.length === 0 ? (
              <div className="empty-evals-card">
                <p>No se encontraron asignaciones de evaluadores para esta propuesta.</p>
              </div>
            ) : (
              <div className="evaluations-grid">
                {assignments.map((asg) => (
                  <div key={asg.id} className="evaluator-card">
                    <div className="evaluator-card-header">
                      <div>
                        <strong>{asg.evaluator_name || asg.evaluator_id || 'Evaluador'}</strong>
                        <div className="evaluator-email">ID Asignación: {asg.id}</div>
                      </div>
                      <span className={`status-pill ${asg.status}`}>
                        {asg.status.toUpperCase()}
                      </span>
                    </div>
                    <div
                      className="evaluator-card-footer"
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                      }}
                    >
                      <span>
                        Asignado:{' '}
                        {asg.assigned_at
                          ? new Date(asg.assigned_at).toLocaleDateString('es-MX')
                          : 'Reciente'}
                      </span>
                      {asg.status === 'assigned' && (
                        <button
                          type="button"
                          className="btn-cancel"
                          style={{
                            padding: '4px 10px',
                            fontSize: '11px',
                            color: '#dc2626',
                            borderColor: '#fca5a5',
                          }}
                          onClick={() => setCancellingAssignment(asg)}
                        >
                          Cancelar Asignación
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Comparativa de Evaluaciones Enviadas */}
          <div className="evaluations-comparison-section">
            <div className="section-header">
              <h4>
                Evaluaciones Técnicas Recibidas para la Revisión #
                {selectedProposal.activeRevisionNumber || 'vigente'}
              </h4>
              <small className="section-note">
                Solo se exponen evaluaciones enviadas por evaluadores autorizados.
              </small>
            </div>

            {loadingData ? (
              <div className="loading-state-card">Cargando evaluaciones desde el backend...</div>
            ) : evaluations.length === 0 ? (
              <div className="empty-evals-card">
                <p>No se han registrado evaluaciones completadas para esta revisión todavía.</p>
                <small>Asigna evaluadores o aguarda el dictamen de las revisiones en curso.</small>
              </div>
            ) : (
              <div className="evaluations-grid">
                {evaluations.map((ev, idx) => (
                  <div key={ev.id || idx} className="evaluator-card">
                    <div className="evaluator-card-header">
                      <div>
                        <strong>{ev.evaluator_id || `Evaluador Asignado ${idx + 1}`}</strong>
                        <div className="evaluator-email">
                          Identidad visible únicamente al coordinador autorizado
                        </div>
                      </div>
                      <span className={`verdict-pill ${ev.verdict}`}>
                        {ev.verdict?.toUpperCase()}
                      </span>
                    </div>

                    <div className="evaluator-score-row">
                      <span>Calificación Final:</span>
                      <strong className="eval-score-num">
                        {ev.calculated_score || 'N/D'} / 100.00 pts
                      </strong>
                    </div>

                    {ev.verdict_justification && (
                      <div className="justification-quote">
                        <strong>Justificación de discrepancia:</strong>
                        <p>{ev.verdict_justification}</p>
                      </div>
                    )}

                    {ev.general_comments && (
                      <div className="general-comments-quote">
                        <strong>Comentarios Generales:</strong>
                        <p>{ev.general_comments}</p>
                      </div>
                    )}

                    {/* Desglose de respuestas por criterio */}
                    <div className="criteria-breakdown">
                      <span className="breakdown-title">Desglose de Criterios:</span>
                      <ul className="breakdown-list">
                        {ev.responses?.map((r, rIdx) => (
                          <li key={rIdx}>
                            <div className="criterion-row-header">
                              <span>Criterio #{rIdx + 1}</span>
                              <strong>Puntuación: {r.score} / 4</strong>
                            </div>
                            {r.observations && (
                              <p className="criterion-obs-text">{r.observations}</p>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="evaluator-card-footer">
                      Enviada el:{' '}
                      {ev.submitted_at
                        ? new Date(ev.submitted_at).toLocaleString('es-MX')
                        : 'Reciente'}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Historial de Decisiones Institucionales */}
          <div className="decision-history-section">
            <h4>Historial de Decisiones del Coordinador</h4>
            {decisions.length === 0 ? (
              <p className="no-decisions-text">
                Aún no se ha registrado ninguna decisión institucional para esta propuesta.
              </p>
            ) : (
              <div className="decisions-timeline">
                {decisions.map((dec, dIdx) => (
                  <div key={dec.id || dIdx} className="decision-timeline-item">
                    <div className="decision-badge-col">
                      <span className={`decision-badge ${dec.decision}`}>
                        {dec.decision.toUpperCase()}
                      </span>
                    </div>
                    <div className="decision-content-col">
                      <div className="decision-meta">
                        <strong>{dec.coordinator_name || 'Coordinador Institucional'}</strong>
                        <span>
                          {new Date(dec.decided_at || dec.created_at || '').toLocaleDateString('es-MX', {
                            year: 'numeric',
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                      <p className="decision-obs">{dec.observations}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal: Asignar Evaluadores */}
      {showAssignModal && selectedProposal && (
        <div className="coordinator-modal-overlay" onClick={() => setShowAssignModal(false)}>
          <div className="coordinator-modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-top">
              <h3>Asignar Evaluadores Institucionales</h3>
              <button
                type="button"
                className="close-icon"
                onClick={() => setShowAssignModal(false)}
              >
                ✕
              </button>
            </div>
            <div className="modal-body-content">
              <p className="modal-instruction">
                Especifica los UUIDs de los evaluadores que revisarán la
                propuesta <strong>{selectedProposal.code}</strong> en la revisión #{activeRevisionId}.
              </p>
              <div className="form-group-custom">
                <label>
                  Identificadores de Evaluadores * (mínimo dos evaluadores distintos, separados por coma o salto de línea)
                </label>
                <textarea
                  rows={4}
                  placeholder="UUID de evaluador 1, UUID de evaluador 2"
                  value={assignEvaluatorIds}
                  onChange={(e) => setAssignEvaluatorIds(e.target.value)}
                />
              </div>
            </div>
            <div className="modal-bottom-actions">
              <button
                type="button"
                className="btn-cancel"
                onClick={() => setShowAssignModal(false)}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="btn-confirm"
                onClick={() => void handleAssignEvaluators()}
                disabled={isAssigning}
              >
                {isAssigning ? 'Asignando...' : 'Confirmar Asignaciones'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Emitir Decisión Institucional */}
      {showDecisionModal && selectedProposal && (
        <div className="coordinator-modal-overlay" onClick={() => setShowDecisionModal(false)}>
          <div className="coordinator-modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-top">
              <h3>Registrar Decisión Institucional</h3>
              <button
                type="button"
                className="close-icon"
                onClick={() => setShowDecisionModal(false)}
              >
                ✕
              </button>
            </div>
            <div className="modal-body-content">
              <div className="form-group-custom">
                <label>Sentido de la Resolución *</label>
                <select
                  value={decisionVerdict}
                  onChange={(e) =>
                    setDecisionVerdict(e.target.value as CoordinatorDecisionVerdict)
                  }
                  className="dropdown-input"
                >
                  <option value="favorable">Favorable (Aprobada para ejecución)</option>
                  <option value="requires_changes">
                    Requiere Ajustes (Solicitar nueva revisión al investigador)
                  </option>
                  <option value="unfavorable">Desfavorable (Rechazada institucionalmente)</option>
                </select>
              </div>

              <div className="form-group-custom">
                <label>Justificación Institucional y Observaciones *</label>
                <textarea
                  rows={5}
                  placeholder="Fundamenta los motivos de la decisión institucional basada en las evaluaciones técnicas recibidas..."
                  value={decisionObservations}
                  onChange={(e) => setDecisionObservations(e.target.value)}
                />
              </div>
            </div>
            <div className="modal-bottom-actions">
              <button
                type="button"
                className="btn-cancel"
                onClick={() => setShowDecisionModal(false)}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="btn-confirm"
                onClick={() => void handleRecordDecision()}
                disabled={isSubmittingDecision}
              >
                {isSubmittingDecision ? 'Registrando en servidor...' : 'Registrar Decisión'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Cancelar Asignación */}
      {cancellingAssignment && (
        <div className="coordinator-modal-overlay" onClick={() => setCancellingAssignment(null)}>
          <div className="coordinator-modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-top">
              <h3>Cancelar Asignación de Evaluador</h3>
              <button
                type="button"
                className="close-icon"
                onClick={() => setCancellingAssignment(null)}
              >
                ✕
              </button>
            </div>
            <div className="modal-body-content">
              <p className="modal-instruction">
                ¿Confirmas la cancelación de la asignación para{' '}
                <strong>
                  {cancellingAssignment.evaluator_name || cancellingAssignment.evaluator_id}
                </strong>
                ?
              </p>
              <div className="form-group-custom">
                <label>Motivo de la Cancelación (opcional)</label>
                <input
                  type="text"
                  className="dropdown-input"
                  placeholder="Motivo formal de la cancelación..."
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                />
              </div>
            </div>
            <div className="modal-bottom-actions">
              <button
                type="button"
                className="btn-cancel"
                onClick={() => setCancellingAssignment(null)}
              >
                Volver
              </button>
              <button
                type="button"
                className="btn-confirm"
                style={{ background: '#dc2626' }}
                onClick={() => void handleCancelAssignment()}
                disabled={isCancelling}
              >
                {isCancelling ? 'Cancelando...' : 'Confirmar Cancelación'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
