import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/useAuth';
import { evaluationService } from '../services/evaluationService';
import type { AssignedReview, ProposalEvaluationRubric } from '../types/proposals';
import './ProposalEvaluation.css';

export default function ProposalEvaluation() {
  const { hasRole } = useAuth();
  const isCoordinator = hasRole('coordinator');
  const isEvaluator = hasRole('evaluator');

  const [reviews, setReviews] = useState<AssignedReview[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Evaluator Review Modal
  const [evaluatingReview, setEvaluatingReview] = useState<AssignedReview | null>(null);
  const [submittingEval, setSubmittingEval] = useState(false);

  // Rubric State
  const [methodologyScore, setMethodologyScore] = useState(20);
  const [methodologyComments, setMethodologyComments] = useState('');
  const [feasibilityScore, setFeasibilityScore] = useState(20);
  const [feasibilityComments, setFeasibilityComments] = useState('');
  const [relevanceScore, setRelevanceScore] = useState(20);
  const [relevanceComments, setRelevanceComments] = useState('');
  const [budgetScore, setBudgetScore] = useState(20);
  const [budgetComments, setBudgetComments] = useState('');
  const [generalObservations, setGeneralObservations] = useState('');
  const [verdict, setVerdict] = useState<'approved' | 'changes_requested' | 'rejected'>('approved');

  // Coordinator Assignment State
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [assignProposalId, setAssignProposalId] = useState('prop-001');
  const [assignEvaluatorName, setAssignEvaluatorName] = useState('Dr. Roberto Vargas');
  const [assignDeadline, setAssignDeadline] = useState('2026-12-15');
  const [assigning, setAssigning] = useState(false);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const data = await evaluationService.getAssignedReviews();
      setReviews(data);
    } catch {
      setError('No fue posible cargar las evaluaciones asignadas.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    evaluationService
      .getAssignedReviews()
      .then((data) => {
        if (active) setReviews(data);
      })
      .catch(() => {
        if (active) setError('No fue posible cargar las evaluaciones asignadas.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const totalScore =
    Number(methodologyScore) +
    Number(feasibilityScore) +
    Number(relevanceScore) +
    Number(budgetScore);

  const openEvaluationModal = (review: AssignedReview) => {
    setEvaluatingReview(review);
    if (review.evaluation) {
      setMethodologyScore(review.evaluation.methodologyScore);
      setMethodologyComments(review.evaluation.methodologyComments);
      setFeasibilityScore(review.evaluation.feasibilityScore);
      setFeasibilityComments(review.evaluation.feasibilityComments);
      setRelevanceScore(review.evaluation.relevanceScore);
      setRelevanceComments(review.evaluation.relevanceComments);
      setBudgetScore(review.evaluation.budgetScore);
      setBudgetComments(review.evaluation.budgetComments);
      setGeneralObservations(review.evaluation.generalObservations);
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
      alert('Por favor, agrega retroalimentación justificada en cada uno de los cuatro criterios.');
      return;
    }

    setSubmittingEval(true);
    setError('');

    try {
      const rubric: ProposalEvaluationRubric = {
        methodologyScore: Number(methodologyScore),
        feasibilityScore: Number(feasibilityScore),
        relevanceScore: Number(relevanceScore),
        budgetScore: Number(budgetScore),
        methodologyComments: methodologyComments.trim(),
        feasibilityComments: feasibilityComments.trim(),
        relevanceComments: relevanceComments.trim(),
        budgetComments: budgetComments.trim(),
        generalObservations: generalObservations.trim(),
        verdict,
      };

      await evaluationService.submitEvaluation(evaluatingReview.reviewId, rubric);
      setSuccess('Evaluación y rúbrica técnica registradas con éxito.');
      setEvaluatingReview(null);
      void loadData();
    } catch {
      setError('Error al registrar la evaluación.');
    } finally {
      setSubmittingEval(false);
    }
  };

  const handleAssignSubmit = async () => {
    setAssigning(true);
    setError('');
    try {
      await evaluationService.assignEvaluatorToProposal(
        assignProposalId,
        'eval-new',
        assignEvaluatorName,
        assignDeadline,
      );
      setSuccess(`Evaluador ${assignEvaluatorName} asignado correctamente.`);
      setShowAssignModal(false);
      void loadData();
    } catch {
      setError('Error al asignar evaluador.');
    } finally {
      setAssigning(false);
    }
  };

  return (
    <div className="eval-container">
      <div className="eval-header">
        <div>
          <span className="eyebrow">DICTAMEN TÉCNICO Y RÚBRICA</span>
          <h1>Evaluación de Propuestas</h1>
          <p className="eval-subtitle">
            {isCoordinator
              ? 'Gestión de asignaciones de pares ciegos y dictámenes institucionales.'
              : 'Revisión técnica de propuestas asignadas con base en rúbricas oficiales.'}
          </p>
        </div>

        {isCoordinator && (
          <button
            type="button"
            className="btn-action primary-submit"
            onClick={() => setShowAssignModal(true)}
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

      {loading ? (
        <div className="empty-state">
          <p>Cargando evaluaciones asignadas...</p>
        </div>
      ) : reviews.length === 0 ? (
        <div className="empty-state">
          <h3>No tienes revisiones pendientes</h3>
          <p>Actualmente no se han asignado nuevas propuestas para tu evaluación.</p>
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
                      {isCompleted ? 'Evaluado' : 'Pendiente de evaluar'}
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
                    <strong>Resumen:</strong> {rev.abstract.slice(0, 160)}...
                  </div>

                  {isCompleted && rev.evaluation && (
                    <div className="rubric-score-badge">
                      <span>✓ Calificación:</span>
                      <span>
                        {rev.evaluation.methodologyScore +
                          rev.evaluation.feasibilityScore +
                          rev.evaluation.relevanceScore +
                          rev.evaluation.budgetScore}{' '}
                        / 100
                      </span>
                      <span>({rev.evaluation.verdict.toUpperCase()})</span>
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
                    {isCompleted ? 'Ver dictamen emitido' : 'Emitir Evaluación con Rúbrica'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Rúbrica */}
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
                <h3 style={{ margin: '0 0 6px', color: '#101b2d' }}>
                  {evaluatingReview.proposalTitle}
                </h3>
                <small style={{ color: '#64748b' }}>
                  Investigador: {evaluatingReview.principalInvestigatorName} · Límite: {evaluatingReview.deadlineDate}
                </small>
              </div>

              <div className="rubric-grid">
                {/* Criterio 1 */}
                <div className="rubric-item">
                  <div className="rubric-header">
                    <strong>1. Metodología y Rigor Científico (0 - 25 pts)</strong>
                    <div className="rubric-score-input">
                      <input
                        type="number"
                        min="0"
                        max="25"
                        value={methodologyScore}
                        onChange={(e) => setMethodologyScore(Math.min(25, Math.max(0, Number(e.target.value))))}
                        disabled={evaluatingReview.status === 'completed' && !isCoordinator}
                      />
                      <span>/ 25</span>
                    </div>
                  </div>
                  <textarea
                    placeholder="Justificación del rigor metodológico, fuentes y diseño de pruebas..."
                    value={methodologyComments}
                    onChange={(e) => setMethodologyComments(e.target.value)}
                    disabled={evaluatingReview.status === 'completed' && !isCoordinator}
                    style={{ minHeight: '65px' }}
                  />
                </div>

                {/* Criterio 2 */}
                <div className="rubric-item">
                  <div className="rubric-header">
                    <strong>2. Viabilidad Técnica y Cronograma (0 - 25 pts)</strong>
                    <div className="rubric-score-input">
                      <input
                        type="number"
                        min="0"
                        max="25"
                        value={feasibilityScore}
                        onChange={(e) => setFeasibilityScore(Math.min(25, Math.max(0, Number(e.target.value))))}
                        disabled={evaluatingReview.status === 'completed' && !isCoordinator}
                      />
                      <span>/ 25</span>
                    </div>
                  </div>
                  <textarea
                    placeholder="Evaluación de tiempos, recursos, personal y factibilidad de entrega..."
                    value={feasibilityComments}
                    onChange={(e) => setFeasibilityComments(e.target.value)}
                    disabled={evaluatingReview.status === 'completed' && !isCoordinator}
                    style={{ minHeight: '65px' }}
                  />
                </div>

                {/* Criterio 3 */}
                <div className="rubric-item">
                  <div className="rubric-header">
                    <strong>3. Relevancia e Impacto Académico (0 - 25 pts)</strong>
                    <div className="rubric-score-input">
                      <input
                        type="number"
                        min="0"
                        max="25"
                        value={relevanceScore}
                        onChange={(e) => setRelevanceScore(Math.min(25, Math.max(0, Number(e.target.value))))}
                        disabled={evaluatingReview.status === 'completed' && !isCoordinator}
                      />
                      <span>/ 25</span>
                    </div>
                  </div>
                  <textarea
                    placeholder="Contribución al estado del arte, pertinencia y aplicabilidad práctica..."
                    value={relevanceComments}
                    onChange={(e) => setRelevanceComments(e.target.value)}
                    disabled={evaluatingReview.status === 'completed' && !isCoordinator}
                    style={{ minHeight: '65px' }}
                  />
                </div>

                {/* Criterio 4 */}
                <div className="rubric-item">
                  <div className="rubric-header">
                    <strong>4. Coherencia Presupuestal (0 - 25 pts)</strong>
                    <div className="rubric-score-input">
                      <input
                        type="number"
                        min="0"
                        max="25"
                        value={budgetScore}
                        onChange={(e) => setBudgetScore(Math.min(25, Math.max(0, Number(e.target.value))))}
                        disabled={evaluatingReview.status === 'completed' && !isCoordinator}
                      />
                      <span>/ 25</span>
                    </div>
                  </div>
                  <textarea
                    placeholder="Análisis de costos, justificación de equipo, materiales y honorarios..."
                    value={budgetComments}
                    onChange={(e) => setBudgetComments(e.target.value)}
                    disabled={evaluatingReview.status === 'completed' && !isCoordinator}
                    style={{ minHeight: '65px' }}
                  />
                </div>
              </div>

              <div className="score-summary-bar">
                <div>
                  <span style={{ fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.8px', color: '#94a3b8' }}>
                    CALIFICACIÓN TOTAL
                  </span>
                  <div className="total-score-number">{totalScore} / 100</div>
                </div>

                <div>
                  <label style={{ fontSize: '12px', display: 'block', marginBottom: '4px', color: '#cbd5e1' }}>
                    Veredicto Propuesto:
                  </label>
                  <select
                    value={verdict}
                    onChange={(e) => setVerdict(e.target.value as 'approved' | 'changes_requested' | 'rejected')}
                    disabled={evaluatingReview.status === 'completed' && !isCoordinator}
                    style={{ padding: '8px 12px', borderRadius: '6px', background: '#1e293b', color: '#ffffff', border: '1px solid #334155' }}
                  >
                    <option value="approved">Aprobado (≥ 80 pts)</option>
                    <option value="changes_requested">Requiere Ajustes (60-79 pts)</option>
                    <option value="rejected">Rechazado (&lt; 60 pts)</option>
                  </select>
                </div>
              </div>

              <div className="form-group" style={{ marginTop: '10px' }}>
                <label>Observaciones y Recomendaciones Generales</label>
                <textarea
                  placeholder="Síntesis final para el comité técnico institucional..."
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
                  {submittingEval ? 'Registrando...' : 'Emitir Dictamen'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal Asignar Evaluador (Coordinador) */}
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
                  <option value="prop-001">RF-2026-001: Modelos de Razonamiento Estructurado</option>
                  <option value="prop-002">RF-2026-002: Optimización de Memoria Genómica</option>
                  <option value="prop-003">RF-2026-003: Plataforma de Trazabilidad Académica</option>
                </select>
              </div>

              <div className="form-group">
                <label>Nombre del Evaluador Titular *</label>
                <input
                  type="text"
                  value={assignEvaluatorName}
                  onChange={(e) => setAssignEvaluatorName(e.target.value)}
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
                {assigning ? 'Asignando...' : 'Confirmar Asignación'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
