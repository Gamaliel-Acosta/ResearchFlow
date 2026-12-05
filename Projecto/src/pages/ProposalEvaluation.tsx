import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/useAuth';
import { evaluationService } from '../services/evaluationService';
import { proposalService } from '../services/proposalService';
import {
  type Evaluation,
  type EvaluationAssignment,
  type EvaluationDraftPayload,
  type EvaluationRubric,
  type EvaluationSubmitPayload,
} from '../types/evaluations';
import { type Proposal } from '../types/proposals';
import { getApiErrorMessage } from '../utils/apiErrors';
import RubricEvaluationForm from '../components/evaluations/RubricEvaluationForm';
import CoordinatorEvaluationViewer from '../components/evaluations/CoordinatorEvaluationViewer';
import './ProposalEvaluation.css';

export default function ProposalEvaluation() {
  const { hasRole } = useAuth();
  const isCoordinator = hasRole('coordinator');
  const isEvaluator = hasRole('evaluator');

  // Modo activo si el usuario cuenta con ambos roles
  const [activeTab, setActiveTab] = useState<'evaluator' | 'coordinator'>(
    isCoordinator ? 'coordinator' : 'evaluator',
  );

  // Estados del Evaluador
  const [assignments, setAssignments] = useState<EvaluationAssignment[]>([]);
  const [activeRubric, setActiveRubric] = useState<EvaluationRubric | null>(null);
  const [evaluatingAssignment, setEvaluatingAssignment] = useState<EvaluationAssignment | null>(
    null,
  );
  const [currentEvaluation, setCurrentEvaluation] = useState<Evaluation | null>(null);
  const [loadingEvaluation, setLoadingEvaluation] = useState(false);

  // Estados del Coordinador
  const [coordinatorProposals, setCoordinatorProposals] = useState<Proposal[]>([]);

  // Estados globales de carga y alertas
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  // Carga de datos principales
  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMessage('');

    try {
      // 1. La rúbrica y las asignaciones provienen del backend.
      if (isEvaluator) {
        setActiveRubric(null);
        try {
          setActiveRubric(await evaluationService.getActiveRubric());
        } catch (err: unknown) {
          setErrorMessage(
            getApiErrorMessage(
              err,
              'No fue posible obtener la rúbrica institucional vigente.',
            ),
          );
        }

        try {
          const asgs = await evaluationService.getEvaluatorAssignments();
          setAssignments(asgs);
        } catch (err: unknown) {
          setErrorMessage(
            getApiErrorMessage(
              err,
              'No fue posible obtener las asignaciones de evaluación desde el backend.',
            ),
          );
        }
      }

      // 3. Si es coordinador, cargar propuestas bajo su ámbito
      if (isCoordinator) {
        try {
          const props = await proposalService.getProposals({ isCoordinator: true });
          setCoordinatorProposals(props);
        } catch (err: unknown) {
          setErrorMessage(
            getApiErrorMessage(
              err,
              'No fue posible obtener las propuestas bajo supervisión institucional.',
            ),
          );
        }
      }
    } finally {
      setLoading(false);
    }
  }, [isCoordinator, isEvaluator]);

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

  // Abrir modal de evaluación técnica
  const handleOpenEvaluation = async (assignment: EvaluationAssignment) => {
    setEvaluatingAssignment(assignment);
    setLoadingEvaluation(true);
    setErrorMessage('');
    setSuccessMessage('');

    try {
      const evalData = await evaluationService.getAssignmentEvaluation(assignment.id);
      setCurrentEvaluation(evalData);
    } catch (err: unknown) {
      setEvaluatingAssignment(null);
      setErrorMessage(
        getApiErrorMessage(
          err,
          'No fue posible consultar la evaluación asignada en el backend.',
        ),
      );
    } finally {
      setLoadingEvaluation(false);
    }
  };

  // Guardar borrador de evaluación (PUT /api/evaluator/assignments/{assignment}/evaluation)
  const handleSaveDraft = async (payload: EvaluationDraftPayload) => {
    if (!evaluatingAssignment) return;

    try {
      const saved = await evaluationService.saveDraftEvaluation(evaluatingAssignment.id, payload);
      setCurrentEvaluation(saved);
      setSuccessMessage('Borrador guardado exitosamente en el servidor.');
    } catch (err: unknown) {
      const message = getApiErrorMessage(err, 'No fue posible guardar el borrador.');
      setErrorMessage(message);
      throw err;
    }
  };

  // Enviar evaluación técnica definitiva (POST /api/evaluator/assignments/{assignment}/evaluation/submit)
  const handleSubmitFinal = async (payload: EvaluationSubmitPayload) => {
    if (!evaluatingAssignment) return;

    try {
      const submitted = await evaluationService.submitEvaluation(evaluatingAssignment.id, payload);
      setCurrentEvaluation(submitted);
      setSuccessMessage(
        `Dictamen registrado y confirmado por el backend. Calificación final: ${submitted.calculated_score || 'N/D'} pts.`,
      );

      void loadData();
    } catch (err: unknown) {
      const message = getApiErrorMessage(err, 'No fue posible enviar la evaluación.');
      setErrorMessage(message);
      throw err;
    }
  };

  return (
    <div className="eval-container">
      {/* Cabecera Principal */}
      <div className="eval-header">
        <div>
          <span className="eyebrow">RÚBRICA INSTITUCIONAL V1.0 · MÓDULO DE EVALUACIONES</span>
          <h1>Evaluación y Supervisión de Propuestas</h1>
          <p className="eval-subtitle">
            {isCoordinator && activeTab === 'coordinator'
              ? 'Supervisión de propuestas, asignación de evaluadores, dictámenes y regla BR-01.'
              : 'Revisión y dictamen de propuestas asignadas con base en la rúbrica institucional fija v1.0.'}
          </p>
        </div>

        {/* Selector de pestañas si el usuario tiene roles de evaluador y coordinador */}
        {isCoordinator && isEvaluator && (
          <div className="role-tab-switch">
            <button
              type="button"
              className={`tab-btn ${activeTab === 'coordinator' ? 'active' : ''}`}
              onClick={() => setActiveTab('coordinator')}
            >
              Supervisión Institucional (Coordinador)
            </button>
            <button
              type="button"
              className={`tab-btn ${activeTab === 'evaluator' ? 'active' : ''}`}
              onClick={() => setActiveTab('evaluator')}
            >
              Mis Asignaciones (Evaluador)
            </button>
          </div>
        )}
      </div>

      {/* Alertas */}
      {successMessage && (
        <div className="eval-alert-box success" role="alert">
          ✓ {successMessage}
        </div>
      )}

      {errorMessage && (
        <div className="eval-alert-box error" role="alert">
          ⚠ {errorMessage}
        </div>
      )}

      {loading ? (
        <div className="loading-state-box">
          <div className="spinner-eval" />
          <p>Cargando información desde el backend institucional...</p>
        </div>
      ) : isCoordinator && activeTab === 'coordinator' ? (
        /* VISTA DEL COORDINADOR */
        <CoordinatorEvaluationViewer
          proposals={coordinatorProposals}
          onRefresh={() => void loadData()}
        />
      ) : (
        /* VISTA DEL EVALUADOR */
        <div className="evaluator-assignments-section">
          <div className="section-title-row">
            <div>
              <h3>Mis Asignaciones de Evaluación</h3>
              <p className="rubric-reference-text">
                Rúbrica activa:{' '}
                <strong>
                  {activeRubric?.name || 'No disponible'}
                  {activeRubric ? ` (v${activeRubric.version})` : ''}
                </strong>
                {activeRubric && (
                  <>
                    {' '}· Máx: {activeRubric.maximum_score} puntos (6 criterios ponderados).
                  </>
                )}
              </p>
            </div>
            <span className="assignments-count-tag">
              {assignments.length} asignaciones registradas
            </span>
          </div>

          {assignments.length === 0 ? (
            <div className="empty-assignments-card">
              <h4>Sin asignaciones de evaluación</h4>
              <p>
                Actualmente no tienes propuestas o revisiones asignadas para dictamen técnico.
              </p>
            </div>
          ) : (
            <div className="assignments-grid">
              {assignments.map((asg) => {
                const isCompleted = asg.status === 'completed';
                const isCancelled = asg.status === 'cancelled';

                return (
                  <div key={asg.id} className={`assignment-card ${asg.status}`}>
                    <div>
                      <div className="assignment-top">
                        <span className="prop-code">
                          {asg.proposal?.code || `PROP-${asg.proposal_id?.slice(0, 8) || 'ASIGNADA'}`}
                        </span>
                        <span className={`status-pill ${asg.status}`}>
                          {isCompleted
                            ? 'Dictamen Emitido'
                            : isCancelled
                            ? 'Asignación Cancelada'
                            : 'Pendiente de Evaluación'}
                        </span>
                      </div>

                      <h4 className="prop-title">
                        {asg.revision?.title || asg.proposal?.title || 'Sin título'}
                      </h4>

                      <div className="prop-meta-list">
                        <span>
                          <strong>Investigador:</strong>{' '}
                          {asg.proposal?.owner?.name || 'No especificado'}
                        </span>
                        <span>
                          <strong>Área / Categoría:</strong>{' '}
                          {asg.revision?.category || asg.proposal?.category || 'General'}
                        </span>
                        <span>
                          <strong>Revisión:</strong> #{asg.revision?.revision_number || 1}
                        </span>
                        <span>
                          <strong>Fecha de Asignación:</strong>{' '}
                          {asg.assigned_at
                            ? new Date(asg.assigned_at).toLocaleDateString('es-MX')
                            : 'N/D'}
                        </span>
                      </div>

                      {(asg.revision?.description || asg.proposal?.description) && (
                        <div className="prop-abstract-preview">
                          <strong>Resumen:</strong>{' '}
                          {(asg.revision?.description || asg.proposal?.description || '').slice(0, 160)}
                          ...
                        </div>
                      )}
                    </div>

                    <div className="assignment-actions">
                      <button
                        type="button"
                        className={`btn-eval-action ${!isCompleted ? 'primary' : 'secondary'}`}
                        onClick={() => void handleOpenEvaluation(asg)}
                        disabled={isCancelled || !activeRubric}
                      >
                        {isCompleted
                          ? 'Consultar Dictamen Emitido'
                          : activeRubric
                            ? 'Evaluar con Rúbrica v1.0'
                            : 'Rúbrica no disponible'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Modal Rúbrica de Evaluación */}
      {evaluatingAssignment && (
        <>
          {loadingEvaluation ? (
            <div className="rubric-modal-overlay">
              <div className="loading-state-box" style={{ background: '#fff', padding: '30px', borderRadius: '12px' }}>
                <div className="spinner-eval" />
                <p>Cargando evaluación desde el servidor...</p>
              </div>
            </div>
          ) : activeRubric ? (
            <RubricEvaluationForm
              key={`${evaluatingAssignment.id}-${currentEvaluation?.id || 'new'}`}
              assignment={evaluatingAssignment}
              initialEvaluation={currentEvaluation}
              rubric={activeRubric}
              isReadOnly={evaluatingAssignment.status === 'completed'}
              onSaveDraft={handleSaveDraft}
              onSubmit={handleSubmitFinal}
              onClose={() => {
                setEvaluatingAssignment(null);
                setCurrentEvaluation(null);
              }}
            />
          ) : (
            <div className="rubric-modal-overlay" role="alert">
              <div className="loading-state-box">
                La rúbrica institucional no está disponible. No se puede iniciar ni enviar una
                evaluación sin la versión activa del backend.
                <button type="button" onClick={() => setEvaluatingAssignment(null)}>
                  Cerrar
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
