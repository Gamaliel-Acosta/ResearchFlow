import { useMemo, useState } from 'react';
import {
  INSTITUTIONAL_RUBRIC_V1,
  RUBRIC_LEVEL_DESCRIPTORS,
  calculateCriterionScore,
  calculateRubricTotal,
  getSuggestedVerdict,
  type Evaluation,
  type EvaluationAssignment,
  type EvaluationCriterionResponse,
  type EvaluationDraftPayload,
  type EvaluationRubric,
  type EvaluationSubmitPayload,
  type EvaluationVerdict,
} from '../../types/evaluations';
import './RubricEvaluationForm.css';

interface RubricEvaluationFormProps {
  assignment: EvaluationAssignment;
  initialEvaluation: Evaluation | null;
  rubric?: EvaluationRubric;
  isReadOnly?: boolean;
  onSaveDraft?: (payload: EvaluationDraftPayload) => Promise<void>;
  onSubmit?: (payload: EvaluationSubmitPayload) => Promise<void>;
  onClose: () => void;
}

export default function RubricEvaluationForm({
  assignment,
  initialEvaluation,
  rubric = INSTITUTIONAL_RUBRIC_V1,
  isReadOnly = false,
  onSaveDraft,
  onSubmit,
  onClose,
}: RubricEvaluationFormProps) {
  const criteria = rubric.criteria;

  // Respuestas por criterio (inicializadas con evaluación existente o vacías)
  const [responses, setResponses] = useState<
    Record<string, { score: number | null; observations: string }>
  >(() => {
    const map: Record<string, { score: number | null; observations: string }> = {};
    for (const c of criteria) {
      const existing = initialEvaluation?.responses.find((r) => r.criterion_id === c.id);
      map[c.id] = {
        score: existing?.score ?? null,
        observations: existing?.observations || '',
      };
    }
    return map;
  });

  const [selectedVerdict, setSelectedVerdict] = useState<EvaluationVerdict>(
    initialEvaluation?.verdict || 'favorable',
  );
  const [verdictJustification, setVerdictJustification] = useState(
    initialEvaluation?.verdict_justification || '',
  );
  const [generalComments, setGeneralComments] = useState(
    initialEvaluation?.general_comments || '',
  );

  const [savingDraft, setSavingDraft] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [formSuccess, setFormSuccess] = useState('');

  // Si la evaluación ya fue enviada, forzar modo de solo lectura
  const effectiveReadOnly = isReadOnly || initialEvaluation?.status === 'submitted';

  // Cálculo ponderado en vivo
  const calculatedTotal = useMemo(() => {
    const list = Object.entries(responses).flatMap(([criterion_id, value]) =>
      value.score === null ? [] : [{ criterion_id, score: value.score }],
    );
    if (list.length !== criteria.length) return null;
    return calculateRubricTotal(list, criteria);
  }, [responses, criteria]);

  // Veredicto sugerido por fórmula institucional
  const suggestedVerdict = useMemo(() => {
    return calculatedTotal === null ? null : getSuggestedVerdict(calculatedTotal);
  }, [calculatedTotal]);

  // Si el usuario no ha modificado manualmente el veredicto en modo interactivo, actualizar al sugerido
  const handleScoreChange = (criterionId: string, score: number) => {
    if (effectiveReadOnly) return;
    setResponses((prev) => ({
      ...prev,
      [criterionId]: {
        ...prev[criterionId],
        score,
      },
    }));
  };

  const handleObservationsChange = (criterionId: string, text: string) => {
    if (effectiveReadOnly) return;
    setResponses((prev) => ({
      ...prev,
      [criterionId]: {
        ...prev[criterionId],
        observations: text,
      },
    }));
  };

  // Convertir a formato del contrato
  const getResponsesPayload = (): EvaluationCriterionResponse[] => {
    return Object.entries(responses).flatMap(([criterion_id, value]) =>
      value.score === null
        ? []
        : [{
            criterion_id,
            score: value.score,
            observations: value.observations.trim(),
          }],
    );
  };

  const handleSaveDraft = async () => {
    if (!onSaveDraft || effectiveReadOnly) return;
    setSavingDraft(true);
    setFormError('');
    setFormSuccess('');

    try {
      for (const criterion of criteria) {
        const response = responses[criterion.id];
        if (
          response?.score !== null &&
          response?.score !== undefined &&
          response.score <= 2 &&
          !response.observations.trim()
        ) {
          setFormError(
            `Las observaciones son obligatorias para el criterio "${criterion.name}" cuando la puntuación es ${response.score}.`,
          );
          return;
        }
      }

      const payload: EvaluationDraftPayload = {
        responses: getResponsesPayload(),
        verdict: selectedVerdict,
        verdict_justification: verdictJustification.trim() || null,
        general_comments: generalComments.trim() || null,
      };

      await onSaveDraft(payload);
      setFormSuccess('Borrador guardado exitosamente en el servidor.');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error al guardar el borrador.';
      setFormError(msg);
    } finally {
      setSavingDraft(false);
    }
  };

  const handleSubmitEvaluation = async () => {
    if (!onSubmit || effectiveReadOnly) return;

    setFormError('');
    setFormSuccess('');

    // 1. Validar que los 6 criterios estén respondidos
    for (const c of criteria) {
      const r = responses[c.id];
      if (!r || r.score === null || r.score < 0 || r.score > 4) {
        setFormError(`El criterio "${c.name}" no tiene una puntuación válida asignada (0 a 4).`);
        return;
      }

      // 2. Observaciones obligatorias para 0, 1 o 2
      if (r.score <= 2 && (!r.observations || !r.observations.trim())) {
        setFormError(
          `Las observaciones son obligatorias para el criterio "${c.name}" debido a que la calificación es ${r.score} (No presentado, Deficiente o Parcial).`,
        );
        return;
      }
    }

    if (suggestedVerdict === null) {
      setFormError('Completa todos los criterios para calcular el veredicto sugerido.');
      return;
    }

    // 3. Justificación obligatoria si el veredicto difiere del sugerido
    if (selectedVerdict !== suggestedVerdict && !verdictJustification.trim()) {
      setFormError(
        `El veredicto seleccionado (${getVerdictLabel(selectedVerdict)}) difiere del veredicto sugerido por la rúbrica (${getVerdictLabel(suggestedVerdict)}). Debes ingresar una justificación obligatoria.`,
      );
      return;
    }

    const confirmSubmit = window.confirm(
      '¿Confirmas el envío formal de esta evaluación técnica?\n\n' +
        'Una vez enviada, el dictamen quedará bloqueado de forma inmutable y se emitirá al comité institucional.',
    );
    if (!confirmSubmit) return;

    setSubmitting(true);

    try {
      const payload: EvaluationSubmitPayload = {
        responses: getResponsesPayload(),
        verdict: selectedVerdict,
        verdict_justification:
          selectedVerdict !== suggestedVerdict ? verdictJustification.trim() : null,
        general_comments: generalComments.trim() || null,
      };

      await onSubmit(payload);
      setFormSuccess('Evaluación enviada y confirmada por el servidor.');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error al enviar la evaluación formal.';
      setFormError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const getVerdictLabel = (v: EvaluationVerdict): string => {
    switch (v) {
      case 'favorable':
        return 'Favorable';
      case 'requires_changes':
        return 'Requiere Ajustes';
      case 'unfavorable':
        return 'Desfavorable';
      default:
        return v;
    }
  };

  return (
    <div className="rubric-modal-overlay" onClick={onClose}>
      <div className="rubric-modal-container" onClick={(e) => e.stopPropagation()}>
        {/* Cabecera del modal */}
        <div className="rubric-modal-header">
          <div>
            <div className="rubric-eyebrow">
              {rubric.name} · Versión {rubric.version}
            </div>
            <h2>
              Evaluación Técnica:{' '}
              {assignment.proposal?.code || assignment.proposal?.title || 'Propuesta'}
            </h2>
            <div className="rubric-proposal-meta">
              <span>
                <strong>Investigador:</strong>{' '}
                {assignment.proposal?.owner?.name || 'No especificado'}
              </span>
              <span>
                <strong>Área/Categoría:</strong>{' '}
                {assignment.proposal?.category || 'General'}
              </span>
              <span>
                <strong>Revisión:</strong>{' '}
                #{assignment.revision?.revision_number || 1}
              </span>
            </div>
          </div>
          <button
            type="button"
            className="rubric-close-btn"
            onClick={onClose}
            aria-label="Cerrar modal"
          >
            ✕
          </button>
        </div>

        {/* Notificaciones */}
        {effectiveReadOnly && (
          <div className="rubric-status-banner read-only">
            🔒 Evaluación enviada el{' '}
            {initialEvaluation?.submitted_at
              ? new Date(initialEvaluation.submitted_at).toLocaleDateString('es-MX', {
                  year: 'numeric',
                  month: 'long',
                  day: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })
              : 'registro institucional'}
            . El dictamen se encuentra inmutable en modo de solo lectura.
          </div>
        )}

        {formSuccess && (
          <div className="rubric-status-banner success" role="alert">
            ✓ {formSuccess}
          </div>
        )}

        {formError && (
          <div className="rubric-status-banner error" role="alert">
            ⚠ {formError}
          </div>
        )}

        {/* Resumen de la propuesta */}
        {assignment.proposal?.description && (
          <div className="rubric-summary-card">
            <strong>Resumen Ejecutivo de la Propuesta:</strong>
            <p>{assignment.proposal.description}</p>
          </div>
        )}

        {/* Lista de los 6 Criterios Institucionales */}
        <div className="rubric-criteria-list">
          {criteria.map((c, index) => {
            const currentResp = responses[c.id] || { score: null, observations: '' };
            const weightNum = typeof c.weight === 'string' ? parseFloat(c.weight) : c.weight;
            const weightedScore =
              currentResp.score === null
                ? null
                : calculateCriterionScore(currentResp.score, weightNum);
            const isMandatoryObs =
              currentResp.score !== null && currentResp.score <= 2;
            const levels = c.descriptors?.levels || RUBRIC_LEVEL_DESCRIPTORS;

            return (
              <div
                key={c.id}
                className={`rubric-criterion-card ${
                  isMandatoryObs && !currentResp.observations.trim() && !effectiveReadOnly
                    ? 'requires-attention'
                    : ''
                }`}
              >
                <div className="criterion-top-bar">
                  <div className="criterion-title-group">
                    <span className="criterion-number">{index + 1}</span>
                    <div>
                      <h4 className="criterion-title">{c.name}</h4>
                      <p className="criterion-desc">{c.description}</p>
                    </div>
                  </div>
                  <div className="criterion-weight-tag">
                    <span>Ponderación:</span>
                    <strong>{weightNum}%</strong>
                  </div>
                </div>

                {/* Aspectos de evaluación si existen */}
                {c.descriptors?.aspects && c.descriptors.aspects.length > 0 && (
                  <div className="criterion-aspects-box">
                    <span className="aspects-label">Aspectos evaluados:</span>
                    <ul className="aspects-list">
                      {c.descriptors.aspects.map((aspect, aIdx) => (
                        <li key={aIdx}>{aspect}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Selector de nivel (Escala fija 0 a 4) */}
                <div className="criterion-levels-container">
                  <label className="levels-header-label">
                    Puntuación del criterio (Escala institucional 0–4):
                  </label>
                  <div className="levels-grid">
                    {levels.map((lvl) => {
                      const isSelected = currentResp.score === lvl.score;
                      return (
                        <button
                          key={lvl.score}
                          type="button"
                          className={`level-choice-btn ${isSelected ? 'selected' : ''}`}
                          onClick={() => handleScoreChange(c.id, lvl.score)}
                          disabled={effectiveReadOnly}
                        >
                          <div className="level-score-badge">{lvl.score}</div>
                          <div className="level-info">
                            <strong>{lvl.score} · {lvl.label}</strong>
                            <small>{lvl.description}</small>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Ponderación calculada del criterio */}
                <div className="criterion-score-calc-row">
                  <span>
                    Fórmula: ({currentResp.score ?? '—'} / 4) × {weightNum}% =
                  </span>
                  <strong className="criterion-calculated-points">
                    {weightedScore === null ? '—' : `${weightedScore.toFixed(2)} pts`}
                  </strong>
                </div>

                {/* Campo de observaciones */}
                <div className="criterion-obs-group">
                  <label>
                    Observaciones técnicas del criterio{' '}
                    {isMandatoryObs && (
                      <span className="mandatory-flag">
                        * (Obligatorias para calificación {currentResp.score})
                      </span>
                    )}
                  </label>
                  <textarea
                    placeholder={
                      isMandatoryObs
                        ? 'Explica detalladamente las deficiencias, ausencias o ajustes requeridos...'
                        : 'Comentarios, fortalezas o sugerencias sobre este criterio...'
                    }
                    value={currentResp.observations}
                    onChange={(e) => handleObservationsChange(c.id, e.target.value)}
                    disabled={effectiveReadOnly}
                    rows={3}
                  />
                </div>
              </div>
            );
          })}
        </div>

        {/* Barra de Calificación Global y Veredictos */}
        <div className="rubric-global-summary">
          <div className="summary-score-col">
            <span className="summary-label">Calificación Total Ponderada</span>
            <div className="summary-total-score">
              {calculatedTotal === null ? '—' : calculatedTotal.toFixed(2)}{' '}
              <span className="max-score-sub">/ {rubric.maximum_score}</span>
            </div>
            <div className="summary-formula-legend">
              Suma ponderada de los 6 criterios institucionales
            </div>
          </div>

          <div className="summary-verdict-col">
            <div className="suggested-verdict-box">
              <span className="verdict-label">Veredicto sugerido por rúbrica:</span>
              <span className={`verdict-pill ${suggestedVerdict || 'pending'}`}>
                {suggestedVerdict ? getVerdictLabel(suggestedVerdict) : 'Pendiente'}
              </span>
              <small className="verdict-rule-note">
                {calculatedTotal === null
                  ? 'Selecciona puntuaciones para calcular la sugerencia'
                  : calculatedTotal >= 85
                  ? '85.00 a 100.00 pts → Favorable'
                  : calculatedTotal >= 70
                  ? '70.00 a 84.99 pts → Requiere Ajustes'
                  : '0.00 a 69.99 pts → Desfavorable'}
              </small>
            </div>

            <div className="selected-verdict-box">
              <label htmlFor="final-verdict-select">
                <strong>Veredicto emitido por el evaluador *</strong>
              </label>
              <select
                id="final-verdict-select"
                value={selectedVerdict}
                onChange={(e) => setSelectedVerdict(e.target.value as EvaluationVerdict)}
                disabled={effectiveReadOnly}
                className="verdict-select"
              >
                <option value="favorable">Favorable</option>
                <option value="requires_changes">Requiere Ajustes (Requires Changes)</option>
                <option value="unfavorable">Desfavorable (Unfavorable)</option>
              </select>
            </div>
          </div>
        </div>

        {/* Justificación obligatoria si difiere del veredicto sugerido */}
        {suggestedVerdict !== null && selectedVerdict !== suggestedVerdict && (
          <div className="verdict-divergence-card">
            <label>
              <strong>Justificación de discrepancia con la rúbrica *</strong>
              <small style={{ display: 'block', color: '#b45309' }}>
                Has seleccionado un veredicto ({getVerdictLabel(selectedVerdict)}) que no coincide
                con el resultado sugerido ({getVerdictLabel(suggestedVerdict)}). La normativa exige
                fundamentar formalmente los motivos técnicos.
              </small>
            </label>
            <textarea
              placeholder="Escribe la justificación técnica que sustenta este veredicto..."
              value={verdictJustification}
              onChange={(e) => setVerdictJustification(e.target.value)}
              disabled={effectiveReadOnly}
              rows={3}
            />
          </div>
        )}

        {/* Comentarios Generales */}
        <div className="general-comments-card">
          <label>
            <strong>Comentarios y recomendaciones generales para la propuesta</strong>
          </label>
          <textarea
            placeholder="Síntesis general del dictamen de evaluación técnica..."
            value={generalComments}
            onChange={(e) => setGeneralComments(e.target.value)}
            disabled={effectiveReadOnly}
            rows={3}
          />
        </div>

        {/* Pie de acciones */}
        <div className="rubric-modal-footer">
          <button type="button" className="btn-secondary" onClick={onClose}>
            {effectiveReadOnly ? 'Cerrar' : 'Cancelar'}
          </button>

          {!effectiveReadOnly && (
            <div className="action-buttons-group">
              <button
                type="button"
                className="btn-draft"
                onClick={() => void handleSaveDraft()}
                disabled={savingDraft || submitting}
              >
                {savingDraft ? 'Guardando...' : 'Guardar Borrador'}
              </button>

              <button
                type="button"
                className="btn-submit-final"
                onClick={() => void handleSubmitEvaluation()}
                disabled={savingDraft || submitting}
              >
                {submitting ? 'Enviando al servidor...' : 'Enviar Evaluación Definitiva'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
