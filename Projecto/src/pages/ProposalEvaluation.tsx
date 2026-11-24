import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/useAuth';
import { evaluationService } from '../services/evaluationService';
import { proposalService } from '../services/proposalService';
import {
  validateBR01Activation,
  type AssignedReview,
  type Proposal,
  type ProposalEvaluationRubric,
} from '../types/proposals';
import { getApiErrorMessage } from '../utils/apiErrors';
import './ProposalEvaluation.css';

export default function ProposalEvaluation() {
  const { hasRole } = useAuth();
  const isCoordinator = hasRole('coordinator');
  const isEvaluator = hasRole('evaluator');

  const [reviews, setReviews] = useState<AssignedReview[]>([]);
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Evaluator Review Modal
  const [evaluatingReview, setEvaluatingReview] = useState<AssignedReview | null>(null);
  const [submittingEval, setSubmittingEval] = useState(false);

  // Rubric State (No inventar puntuaciones ni umbrales artificiales)
  const [methodologyScore, setMethodologyScore] = useState<number | undefined>(20);
  const [methodologyComments, setMethodologyComments] = useState('');
  const [feasibilityScore, setFeasibilityScore] = useState<number | undefined>(20);
  const [feasibilityComments, setFeasibilityComments] = useState('');
  const [relevanceScore, setRelevanceScore] = useState<number | undefined>(20);
  const [relevanceComments, setRelevanceComments] = useState('');
  const [budgetScore, setBudgetScore] = useState<number | undefined>(20);
  const [budgetComments, setBudgetComments] = useState('');
  const [generalObservations, setGeneralObservations] = useState('');
  const [verdict, setVerdict] = useState<'approved' | 'changes_requested' | 'rejected'>('approved');

  // Coordinator Assignment State
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [assignProposalId, setAssignProposalId] = useState('');
  const [assignEvaluatorId, setAssignEvaluatorId] = useState('');
  const [assignDeadline, setAssignDeadline] = useState('2026-12-15');
  const [assigning, setAssigning] = useState(false);

  // Coordinator Decision Modal
  const [decidingProposal, setDecidingProposal] = useState<Proposal | null>(null);
  const [coordinatorVerdict, setCoordinatorVerdict] = useState<'approved' | 'changes_requested' | 'rejected'>('approved');
  const [coordinatorObservations, setCoordinatorObservations] = useState('');
  const [submittingDecision, setSubmittingDecision] = useState(false);

  // Activation State (BR-01)
  const [activatingProposalId, setActivatingProposalId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      if (isCoordinator) {
        const [revData, propData] = await Promise.allSettled([
          evaluationService.getAssignedReviews(),
          proposalService.getProposals({ isCoordinator: true }),
        ]);

        if (revData.status === 'fulfilled') {
          setReviews(revData.value);
        } else {
          setError(getApiErrorMessage(revData.reason, 'Error al obtener revisiones.'));
        }

        if (propData.status === 'fulfilled') {
          setProposals(propData.value);
        } else if (revData.status === 'fulfilled') {
          // Si solo falló la carga de propuestas, reportar
          setError(getApiErrorMessage(propData.reason, 'Error al obtener propuestas de coordinación.'));
        }
      } else {
        const revData = await evaluationService.getAssignedReviews();
        setReviews(revData);
      }
    } catch (err) {
      setError(
        getApiErrorMessage(
          err,
          'No fue posible cargar las evaluaciones asignadas desde el backend.',
        ),
      );
    } finally {
      setLoading(false);
    }
  }, [isCoordinator]);

  useEffect(() => {
    let active = true;

    const initialize = async () => {
      await Promise.resolve();
      if (active) {
        await loadData();
      }
    };

    void initialize();

    return () => {
      active = false;
    };
  }, [loadData]);

  const openEvaluationModal = (review: AssignedReview) => {
    setEvaluatingReview(review);
    if (review.evaluation) {
      setMethodologyScore(review.evaluation.methodologyScore);
      setMethodologyComments(review.evaluation.methodologyComments || '');
      setFeasibilityScore(review.evaluation.feasibilityScore);
      setFeasibilityComments(review.evaluation.feasibilityComments || '');
      setRelevanceScore(review.evaluation.relevanceScore);
      setRelevanceComments(review.evaluation.relevanceComments || '');
      setBudgetScore(review.evaluation.budgetScore);
      setBudgetComments(review.evaluation.budgetComments || '');
      setGeneralObservations(review.evaluation.generalObservations || '');
      setVerdict(review.evaluation.verdict);
    } else {
      setMethodologyScore(20);
      setMethodologyComments('');
      setFeasibilityScore(20);
      setFeasibilityComments('');
      setRelevanceScore(20);
      setRelevanceComments('');
      setBudgetScore(20);
      setBudgetComments('');
      setGeneralObservations('');
      setVerdict('approved');
    }
  };

  const handleSubmitEvaluation = async () => {
    if (!evaluatingReview) return;
    if (
      !methodologyComments.trim() ||
      !feasibilityComments.trim() ||
      !relevanceComments.trim() ||
      !budgetComments.trim()
    ) {
      alert('Debes justificar tus observaciones técnicas en cada uno de los criterios.');
      return;
    }

    setSubmittingEval(true);
    setError('');

    try {
      const rubric: ProposalEvaluationRubric = {
        methodologyScore: methodologyScore !== undefined ? Number(methodologyScore) : undefined,
        feasibilityScore: feasibilityScore !== undefined ? Number(feasibilityScore) : undefined,
        relevanceScore: relevanceScore !== undefined ? Number(relevanceScore) : undefined,
        budgetScore: budgetScore !== undefined ? Number(budgetScore) : undefined,
        methodologyComments: methodologyComments.trim(),
        feasibilityComments: feasibilityComments.trim(),
        relevanceComments: relevanceComments.trim(),
        budgetComments: budgetComments.trim(),
        generalObservations: generalObservations.trim(),
        verdict,
      };

      await evaluationService.submitEvaluation(evaluatingReview.reviewId, rubric);
      setSuccess('Dictamen de evaluación técnica confirmado y registrado por el servidor.');
      setEvaluatingReview(null);
      void loadData();
    } catch (err) {
      setError(
        getApiErrorMessage(
          err,
          'No fue posible registrar la evaluación. La operación no fue confirmada por el backend.',
        ),
      );
    } finally {
      setSubmittingEval(false);
    }
  };

  const handleAssignSubmit = async () => {
    if (!assignProposalId || !assignEvaluatorId.trim()) {
      alert('Selecciona una propuesta y especifica el identificador del evaluador.');
      return;
    }

    setAssigning(true);
    setError('');
    try {
      await evaluationService.assignEvaluatorToProposal(
        assignProposalId,
        assignEvaluatorId.trim(),
        assignDeadline,
      );
      setSuccess('Asignación de evaluador registrada y confirmada por el servidor.');
      setShowAssignModal(false);
      void loadData();
    } catch (err) {
      setError(
        getApiErrorMessage(
          err,
          'No fue posible registrar la asignación de evaluador en el backend.',
        ),
      );
    } finally {
      setAssigning(false);
    }
  };

  const handleDecisionSubmit = async () => {
    if (!decidingProposal) return;
    if (!coordinatorObservations.trim()) {
      alert('Por favor redacta la justificación institucional de la resolución.');
      return;
    }

    setSubmittingDecision(true);
    setError('');

    try {
      const res = await evaluationService.issueInstitutionalDecision(
        decidingProposal.id,
        coordinatorVerdict,
        coordinatorObservations.trim(),
      );
      setSuccess(res.message || 'Resolución institucional registrada en el servidor.');
      setDecidingProposal(null);
      setCoordinatorObservations('');
      void loadData();
    } catch (err) {
      setError(
        getApiErrorMessage(
          err,
          'No fue posible registrar la resolución institucional en el backend.',
        ),
      );
    } finally {
      setSubmittingDecision(false);
    }
  };

  const handleActivateProject = async (proposal: Proposal) => {
    const br01 = validateBR01Activation(proposal);
    if (!br01.isEligible) {
      alert(`No es posible activar el proyecto (Regla BR-01):\n\n${br01.reasons.join('\n')}`);
      return;
    }

    if (!window.confirm(`¿Confirmas la activación institucional del proyecto para la propuesta "${proposal.title}" conforme a la regla BR-01?`)) {
      return;
    }

    setActivatingProposalId(proposal.id);
    setError('');

    try {
      const res = await evaluationService.activateProject(proposal.id);
      setSuccess(`Activación institucional confirmada por el backend: ${res.message}`);
      void loadData();
    } catch (err) {
      setError(
        getApiErrorMessage(
          err,
          'No fue posible activar el proyecto. El backend rechazó la solicitud o no está disponible.',
        ),
      );
    } finally {
      setActivatingProposalId(null);
    }
  };

  return (
    <div className="eval-container">
      <div className="eval-header">
        <div>
          <span className="eyebrow">DICTAMEN TÉCNICO Y EVALUACIONES</span>
          <h1>Evaluación y Supervisión Institucional</h1>
          <p className="eval-subtitle">
            {isCoordinator
              ? 'Supervisión de evaluaciones, dictámenes institucionales y activación de proyectos (BR-01).'
              : 'Revisión técnica de propuestas asignadas con base en rúbricas institucionales.'}
          </p>
        </div>

        {isCoordinator && (
          <button
            type="button"
            className="btn-action primary-submit"
            onClick={() => {
              setAssignProposalId(proposals[0]?.id || '');
              setShowAssignModal(true);
            }}
            style={{ padding: '10px 18px', fontSize: '13px' }}
          >
            + Asignar Evaluador
          </button>
        )}
      </div>

      {success && (
        <div style={{ background: '#ecfdf5', color: '#065f46', padding: '12px 16px', borderRadius: '8px', border: '1px solid #a7f3d0' }}>
          {success}
        </div>
      )}

      {error && (
        <div style={{ background: '#fef2f2', color: '#991b1b', padding: '12px 16px', borderRadius: '8px', border: '1px solid #fecaca' }}>
          {error}
        </div>
      )}

      {/* Vista del Evaluador: Revisiones Asignadas */}
      <div>
        <h3 style={{ margin: '0 0 12px', fontSize: '16px', color: '#101b2d' }}>
          {isCoordinator ? 'Revisiones Asignadas en Trámite' : 'Mis Revisiones Asignadas'}
        </h3>

        {loading ? (
          <div className="empty-state">
            <p>Cargando evaluaciones...</p>
          </div>
        ) : reviews.length === 0 ? (
          <div className="empty-state">
            <h3>No hay evaluaciones registradas</h3>
            <p>No se encontraron revisiones asignadas en el servidor.</p>
          </div>
        ) : (
          <div className="eval-grid">
            {reviews.map((rev) => {
              const isCompleted = rev.status === 'completed';
              return (
                <div key={rev.reviewId} className="eval-card">
                  <div>
                    <div className="eval-card-top">
                      <span style={{ fontSize: '12px', fontWeight: 700, color: '#277e82' }}>
                        {rev.proposalCode}
                      </span>
                      <span className={`status-badge ${isCompleted ? 'approved' : 'in_review'}`}>
                        {isCompleted ? 'Dictamen emitido' : 'Pendiente de dictamen'}
                      </span>
                    </div>

                    <h3>{rev.proposalTitle}</h3>

                    <div className="eval-meta">
                      <span>
                        <strong>Área:</strong> {rev.researchArea}
                      </span>
                      <span>
                        <strong>Investigador:</strong> {rev.principalInvestigatorName}
                      </span>
                      <span>
                        <strong>Fecha límite:</strong> {rev.deadlineDate}
                      </span>
                    </div>

                    <div className="eval-abstract-box">
                      <strong>Resumen:</strong> {rev.abstract.slice(0, 150)}...
                    </div>

                    {isCompleted && rev.evaluation && (
                      <div className="rubric-score-badge">
                        <span>Dictamen:</span>
                        <strong style={{ textTransform: 'uppercase' }}>
                          {rev.evaluation.verdict === 'approved' ? 'Favorable (Aprobado)' : rev.evaluation.verdict}
                        </strong>
                      </div>
                    )}
                  </div>

                  <div style={{ display: 'flex', gap: '8px', marginTop: '14px' }}>
                    <button
                      type="button"
                      className={`btn-action ${!isCompleted ? 'primary-submit' : ''}`}
                      onClick={() => openEvaluationModal(rev)}
                      style={{ width: '100%' }}
                    >
                      {isCompleted ? 'Ver dictamen emitido' : 'Emitir Evaluación y Rúbrica'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Sección exclusiva de Coordinación: Supervisión de Propuestas y Activación (Regla BR-01) */}
      {isCoordinator && (
        <div style={{ marginTop: '28px' }}>
          <div style={{ marginBottom: '12px' }}>
            <h3 style={{ margin: 0, fontSize: '16px', color: '#101b2d' }}>
              Supervisión de Propuestas y Regla de Activación (BR-01)
            </h3>
            <p style={{ margin: '4px 0 0', fontSize: '12px', color: '#64748b' }}>
              <strong>Regla BR-01:</strong> La activación de un proyecto requiere al menos dos
              evaluaciones favorables de evaluadores distintos sobre la misma revisión vigente y una
              decisión institucional favorable del coordinador.
            </p>
          </div>

          <div className="table-card">
            {proposals.length === 0 ? (
              <div className="empty-state">
                <p>No hay propuestas disponibles para supervisión institucional.</p>
              </div>
            ) : (
              <table className="proposals-table">
                <thead>
                  <tr>
                    <th>Propuesta</th>
                    <th>Evaluaciones Registradas</th>
                    <th>Resolución Coordinador</th>
                    <th>Criterio BR-01</th>
                    <th>Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {proposals.map((prop) => {
                    const br01Status = validateBR01Activation(prop);
                    const evalList = prop.evaluations || [];
                    const favorableCount = evalList.filter((e) => e.verdict === 'approved').length;

                    return (
                      <tr key={prop.id}>
                        <td className="proposal-title-cell" style={{ maxWidth: '280px' }}>
                          <strong>{prop.code}: {prop.title}</strong>
                          <small>{prop.principalInvestigator.name}</small>
                        </td>
                        <td>
                          <div style={{ fontSize: '12px' }}>
                            <strong>{evalList.length} evaluaciones</strong> ({favorableCount} favorables)
                          </div>
                        </td>
                        <td>
                          {prop.coordinatorDecision ? (
                            <span className={`status-badge ${prop.coordinatorDecision.verdict === 'approved' ? 'approved' : 'changes_requested'}`}>
                              {prop.coordinatorDecision.verdict === 'approved' ? 'Favorable' : prop.coordinatorDecision.verdict}
                            </span>
                          ) : (
                            <span style={{ color: '#94a3b8', fontSize: '12px' }}>Pendiente</span>
                          )}
                        </td>
                        <td>
                          {br01Status.isEligible ? (
                            <span style={{ color: '#047857', fontWeight: 700, fontSize: '12px' }}>
                              ✓ Cumple BR-01
                            </span>
                          ) : (
                            <span style={{ color: '#b45309', fontSize: '11px' }} title={br01Status.reasons.join(' | ')}>
                              ⏳ {br01Status.reasons[0]}
                            </span>
                          )}
                        </td>
                        <td>
                          <div className="table-actions">
                            <button
                              type="button"
                              className="btn-action"
                              onClick={() => {
                                setDecidingProposal(prop);
                                setCoordinatorVerdict(prop.coordinatorDecision?.verdict || 'approved');
                                setCoordinatorObservations(prop.coordinatorDecision?.observations || '');
                              }}
                            >
                              Dictaminar
                            </button>

                            <button
                              type="button"
                              className="btn-action primary-submit"
                              disabled={!br01Status.isEligible || activatingProposalId === prop.id}
                              onClick={() => void handleActivateProject(prop)}
                              title={
                                !br01Status.isEligible
                                  ? `Bloqueado por BR-01: ${br01Status.reasons.join(' ')}`
                                  : 'Activar proyecto en el sistema'
                              }
                            >
                              {activatingProposalId === prop.id ? 'Activando...' : 'Activar Proyecto'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* Modal Rúbrica de Evaluación */}
      {evaluatingReview && (
        <div className="modal-overlay" onClick={() => setEvaluatingReview(null)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Rúbrica de Evaluación: {evaluatingReview.proposalCode}</h2>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setEvaluatingReview(null)}
              >
                ✕
              </button>
            </div>

            <div className="modal-body">
              <div>
                <h3 style={{ margin: '0 0 4px', color: '#101b2d' }}>
                  {evaluatingReview.proposalTitle}
                </h3>
                <small style={{ color: '#64748b' }}>
                  Investigador: {evaluatingReview.principalInvestigatorName}
                </small>
              </div>

              <div className="rubric-grid">
                <div className="rubric-item">
                  <div className="rubric-header">
                    <strong>1. Metodología y Rigor Científico</strong>
                  </div>
                  <textarea
                    placeholder="Observaciones sobre la metodología y rigor..."
                    value={methodologyComments}
                    onChange={(e) => setMethodologyComments(e.target.value)}
                    disabled={evaluatingReview.status === 'completed' && !isCoordinator}
                    style={{ minHeight: '65px' }}
                  />
                </div>

                <div className="rubric-item">
                  <div className="rubric-header">
                    <strong>2. Viabilidad Técnica y Cronograma</strong>
                  </div>
                  <textarea
                    placeholder="Observaciones sobre viabilidad técnica y plazos..."
                    value={feasibilityComments}
                    onChange={(e) => setFeasibilityComments(e.target.value)}
                    disabled={evaluatingReview.status === 'completed' && !isCoordinator}
                    style={{ minHeight: '65px' }}
                  />
                </div>

                <div className="rubric-item">
                  <div className="rubric-header">
                    <strong>3. Relevancia e Impacto Académico</strong>
                  </div>
                  <textarea
                    placeholder="Observaciones sobre pertinencia y relevancia..."
                    value={relevanceComments}
                    onChange={(e) => setRelevanceComments(e.target.value)}
                    disabled={evaluatingReview.status === 'completed' && !isCoordinator}
                    style={{ minHeight: '65px' }}
                  />
                </div>

                <div className="rubric-item">
                  <div className="rubric-header">
                    <strong>4. Coherencia Presupuestal</strong>
                  </div>
                  <textarea
                    placeholder="Observaciones sobre coherencia de recursos y presupuesto..."
                    value={budgetComments}
                    onChange={(e) => setBudgetComments(e.target.value)}
                    disabled={evaluatingReview.status === 'completed' && !isCoordinator}
                    style={{ minHeight: '65px' }}
                  />
                </div>
              </div>

              <div style={{ background: '#f8fafc', padding: '16px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                <label style={{ fontSize: '12px', fontWeight: 700, color: '#1e293b', display: 'block', marginBottom: '6px' }}>
                  Veredicto del Evaluador *
                </label>
                <select
                  value={verdict}
                  onChange={(e) => setVerdict(e.target.value as 'approved' | 'changes_requested' | 'rejected')}
                  disabled={evaluatingReview.status === 'completed' && !isCoordinator}
                  style={{ width: '100%', padding: '9px 12px', borderRadius: '6px', border: '1px solid #cbd5e1' }}
                >
                  <option value="approved">Favorable (Aprobado)</option>
                  <option value="changes_requested">Requiere Ajustes</option>
                  <option value="rejected">Desfavorable (Rechazado)</option>
                </select>
              </div>

              <div className="form-group" style={{ marginTop: '10px' }}>
                <label>Observaciones Generales de la Revisión</label>
                <textarea
                  placeholder="Síntesis final del dictamen..."
                  value={generalObservations}
                  onChange={(e) => setGeneralObservations(e.target.value)}
                  disabled={evaluatingReview.status === 'completed' && !isCoordinator}
                />
              </div>
            </div>

            <div className="modal-footer">
              <button
                type="button"
                className="btn-action"
                onClick={() => setEvaluatingReview(null)}
              >
                Cerrar
              </button>
              {(isEvaluator || isCoordinator) && evaluatingReview.status !== 'completed' && (
                <button
                  type="button"
                  className="btn-action primary-submit"
                  onClick={() => void handleSubmitEvaluation()}
                  disabled={submittingEval}
                >
                  {submittingEval ? 'Registrando en servidor...' : 'Emitir Dictamen'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal Asignar Evaluador */}
      {showAssignModal && (
        <div className="modal-overlay" onClick={() => setShowAssignModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Asignar Evaluador a Propuesta</h2>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setShowAssignModal(false)}
              >
                ✕
              </button>
            </div>
            <div className="modal-body">
              <div className="form-group">
                <label>Propuesta a Evaluar *</label>
                <select
                  value={assignProposalId}
                  onChange={(e) => setAssignProposalId(e.target.value)}
                >
                  <option value="">Selecciona una propuesta...</option>
                  {proposals.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.code}: {p.title.slice(0, 45)}...
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label>Identificador o Correo del Evaluador *</label>
                <input
                  type="text"
                  placeholder="Ej. eval-uuid o evaluador@universidad.edu.mx"
                  value={assignEvaluatorId}
                  onChange={(e) => setAssignEvaluatorId(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label>Fecha Límite para Emisión de Dictamen *</label>
                <input
                  type="date"
                  value={assignDeadline}
                  onChange={(e) => setAssignDeadline(e.target.value)}
                />
              </div>
            </div>
            <div className="modal-footer">
              <button
                type="button"
                className="btn-action"
                onClick={() => setShowAssignModal(false)}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="btn-action primary-submit"
                onClick={() => void handleAssignSubmit()}
                disabled={assigning}
              >
                {assigning ? 'Asignando en servidor...' : 'Confirmar Asignación'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Resolución del Coordinador */}
      {decidingProposal && (
        <div className="modal-overlay" onClick={() => setDecidingProposal(null)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Resolución Institucional de Coordinación</h2>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setDecidingProposal(null)}
              >
                ✕
              </button>
            </div>
            <div className="modal-body">
              <div>
                <strong style={{ fontSize: '13px' }}>
                  {decidingProposal.code}: {decidingProposal.title}
                </strong>
                <p style={{ margin: '4px 0 0', fontSize: '12px', color: '#64748b' }}>
                  Investigador: {decidingProposal.principalInvestigator.name}
                </p>
              </div>

              <div className="form-group">
                <label>Sentido de la Resolución *</label>
                <select
                  value={coordinatorVerdict}
                  onChange={(e) => setCoordinatorVerdict(e.target.value as 'approved' | 'changes_requested' | 'rejected')}
                >
                  <option value="approved">Favorable (Aprobación)</option>
                  <option value="changes_requested">Ajustes Requeridos</option>
                  <option value="rejected">Rechazado</option>
                </select>
              </div>

              <div className="form-group">
                <label>Justificación Institucional y Observaciones *</label>
                <textarea
                  placeholder="Fundamentación formal del dictamen de coordinación..."
                  value={coordinatorObservations}
                  onChange={(e) => setCoordinatorObservations(e.target.value)}
                  style={{ minHeight: '90px' }}
                />
              </div>
            </div>
            <div className="modal-footer">
              <button
                type="button"
                className="btn-action"
                onClick={() => setDecidingProposal(null)}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="btn-action primary-submit"
                onClick={() => void handleDecisionSubmit()}
                disabled={submittingDecision}
              >
                {submittingDecision ? 'Registrando en servidor...' : 'Registrar Resolución'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
