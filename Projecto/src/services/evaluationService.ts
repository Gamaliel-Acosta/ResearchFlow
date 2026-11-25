import api from './api';
import { isDemoModeEnabled } from '../config/demoMode';
import {
  INSTITUTIONAL_RUBRIC_V1,
  calculateRubricTotal,
  getSuggestedVerdict,
  type CoordinatorDecision,
  type CoordinatorDecisionPayload,
  type Evaluation,
  type EvaluationAssignment,
  type EvaluationDraftPayload,
  type EvaluationRubric,
  type EvaluationSubmitPayload,
  type PublishedFeedback,
} from '../types/evaluations';
import type { AssignedReview, Proposal } from '../types/proposals';

// Fixture demostrativa de asignaciones para desarrollo explícito
const demoAssignmentsFixture: EvaluationAssignment[] = [
  {
    id: 'asg-demo-101',
    proposal_id: 'demo-prop-001',
    revision_id: 'demo-rev-001',
    evaluator_id: 'usr-evaluator-demo',
    evaluator_name: 'Dr. Roberto Mendoza',
    status: 'assigned',
    assigned_at: '2026-11-20T10:00:00Z',
    proposal: {
      id: 'demo-prop-001',
      code: 'DEMO-2026-001',
      title: '[DEMO] Modelos de Razonamiento Estructurado para Auditoría Automatizada de Requisitos SPM',
      description: 'Investigación orientada a reducir tasas de alucinación y elevar la precisión en trazabilidad.',
      category: 'Ingeniería de Software e Inteligencia Artificial',
      owner: {
        id: 'usr-inv-01',
        name: 'Dra. Elena Ramos Morales',
        email: 'elena.ramos@universidad.edu.mx',
      },
    },
    revision: {
      id: 'demo-rev-001',
      proposal_id: 'demo-prop-001',
      revision_number: 1,
      status: 'submitted',
      submitted_at: '2026-11-18T14:30:00Z',
      documents: [
        {
          id: 'doc-001',
          name: 'Propuesta_Tecnica_v1.pdf',
          size: '2.4 MB',
          url: '#',
        },
      ],
    },
  },
  {
    id: 'asg-demo-102',
    proposal_id: 'demo-prop-002',
    revision_id: 'demo-rev-002',
    evaluator_id: 'usr-evaluator-demo',
    evaluator_name: 'Dr. Roberto Mendoza',
    status: 'completed',
    assigned_at: '2026-11-15T09:00:00Z',
    completed_at: '2026-11-22T16:00:00Z',
    proposal: {
      id: 'demo-prop-002',
      code: 'DEMO-2026-002',
      title: '[DEMO] Plataforma Distribuida de Procesamiento de Datos Bioinformáticos',
      description: 'Arquitectura escalable en la nube para análisis genómico distribuido de alto rendimiento.',
      category: 'Biotecnología y Cómputo Científico',
      owner: {
        id: 'usr-inv-02',
        name: 'Dr. Carlos Benítez Vargas',
        email: 'carlos.benitez@universidad.edu.mx',
      },
    },
    revision: {
      id: 'demo-rev-002',
      proposal_id: 'demo-prop-002',
      revision_number: 1,
      status: 'submitted',
      submitted_at: '2026-11-14T11:00:00Z',
      documents: [
        {
          id: 'doc-002',
          name: 'Protocolo_Bioinformatica_v1.pdf',
          size: '3.8 MB',
          url: '#',
        },
      ],
    },
  },
];

// Fixture demostrativa de evaluaciones
const demoEvaluationsFixture: Record<string, Evaluation> = {
  'asg-demo-102': {
    id: 'eval-demo-202',
    assignment_id: 'asg-demo-102',
    rubric_id: 'rubric-v1.0-official',
    status: 'submitted',
    calculated_score: '88.75',
    suggested_verdict: 'favorable',
    verdict: 'favorable',
    verdict_justification: null,
    general_comments: 'Propuesta sólida con planteamiento metodológico adecuado y cronograma viable.',
    submitted_at: '2026-11-22T16:00:00Z',
    evaluator: {
      id: 'usr-evaluator-demo',
      name: 'Dr. Roberto Mendoza',
      email: 'mendoza@universidad.edu.mx',
    },
    responses: [
      { criterion_id: 'crit-1', score: 4, observations: 'Problema claramente delimitado y fundamentado.' },
      { criterion_id: 'crit-2', score: 3, observations: 'Objetivos coherentes con metas verificables.' },
      { criterion_id: 'crit-3', score: 3, observations: 'Antecedentes y referencias recientes y pertinentes.' },
      { criterion_id: 'crit-4', score: 4, observations: 'Diseño metodológico riguroso y bien estructurado.' },
      { criterion_id: 'crit-5', score: 3, observations: 'Cronograma y presupuesto acordes a los objetivos.' },
      { criterion_id: 'crit-6', score: 4, observations: 'Cumple plenamente con lineamientos éticos.' },
    ],
  },
};

// Fixture demostrativa de decisiones del coordinador
const demoDecisionsFixture: Record<string, CoordinatorDecision[]> = {
  'demo-prop-002:demo-rev-002': [
    {
      id: 'dec-demo-301',
      proposal_id: 'demo-prop-002',
      revision_id: 'demo-rev-002',
      coordinator_id: 'usr-coord-01',
      coordinator_name: 'Dra. María Eugenia Soto',
      decision: 'favorable',
      observations: 'Dictamen favorable emitido con base en las evaluaciones favorables recibidas.',
      decision_number: 1,
      created_at: '2026-11-23T11:20:00Z',
    },
  ],
};

export const evaluationService = {
  /**
   * GET /api/evaluation-rubrics/active
   * Obtiene la rúbrica activa vigente v1.0.
   */
  async getActiveRubric(): Promise<EvaluationRubric> {
    if (isDemoModeEnabled()) {
      return INSTITUTIONAL_RUBRIC_V1;
    }

    const response = await api.get<{ data: EvaluationRubric } | EvaluationRubric>(
      '/api/evaluation-rubrics/active',
    );
    return 'data' in response.data && response.data.data
      ? response.data.data
      : (response.data as EvaluationRubric);
  },

  /**
   * GET /api/evaluator/assignments
   * Consulta las asignaciones del evaluador autenticado.
   */
  async getEvaluatorAssignments(): Promise<EvaluationAssignment[]> {
    if (isDemoModeEnabled()) {
      return [...demoAssignmentsFixture];
    }

    const response = await api.get<{ data: EvaluationAssignment[] } | EvaluationAssignment[]>(
      '/api/evaluator/assignments',
    );
    if (Array.isArray(response.data)) {
      return response.data;
    }
    return response.data.data || [];
  },

  /**
   * GET /api/evaluator/assignments/{assignment}
   * Consulta el detalle autorizado de una asignación específica.
   */
  async getAssignmentDetail(assignmentId: string): Promise<EvaluationAssignment> {
    if (isDemoModeEnabled()) {
      const found = demoAssignmentsFixture.find((a) => a.id === assignmentId);
      if (!found) {
        throw new Error(`Asignación demo no encontrada: ${assignmentId}`);
      }
      return found;
    }

    const response = await api.get<{ data: EvaluationAssignment } | EvaluationAssignment>(
      `/api/evaluator/assignments/${assignmentId}`,
    );
    return 'data' in response.data && response.data.data
      ? response.data.data
      : (response.data as EvaluationAssignment);
  },

  /**
   * GET /api/evaluator/assignments/{assignment}/evaluation
   * Consulta la evaluación (borrador o enviada) del evaluador autenticado.
   */
  async getAssignmentEvaluation(assignmentId: string): Promise<Evaluation | null> {
    if (isDemoModeEnabled()) {
      return demoEvaluationsFixture[assignmentId] || null;
    }

    const response = await api.get<{ data: Evaluation | null } | Evaluation | null>(
      `/api/evaluator/assignments/${assignmentId}/evaluation`,
    );
    if (!response.data) return null;
    if (typeof response.data === 'object' && 'data' in response.data) {
      return response.data.data ?? null;
    }
    return response.data as Evaluation;
  },

  /**
   * PUT /api/evaluator/assignments/{assignment}/evaluation
   * Guarda un borrador parcial o completo de evaluación.
   */
  async saveDraftEvaluation(
    assignmentId: string,
    payload: EvaluationDraftPayload,
  ): Promise<Evaluation> {
    if (isDemoModeEnabled()) {
      const score = calculateRubricTotal(payload.responses, INSTITUTIONAL_RUBRIC_V1.criteria);
      const suggested = getSuggestedVerdict(score);
      const updated: Evaluation = {
        id: demoEvaluationsFixture[assignmentId]?.id || `eval-demo-${Date.now()}`,
        assignment_id: assignmentId,
        rubric_id: 'rubric-v1.0-official',
        status: 'draft',
        calculated_score: score.toFixed(2),
        suggested_verdict: suggested,
        verdict: payload.verdict || null,
        verdict_justification: payload.verdict_justification || null,
        general_comments: payload.general_comments || null,
        updated_at: new Date().toISOString(),
        responses: payload.responses,
      };
      demoEvaluationsFixture[assignmentId] = updated;
      return updated;
    }

    const response = await api.put<{ data: Evaluation } | Evaluation>(
      `/api/evaluator/assignments/${assignmentId}/evaluation`,
      payload,
    );
    return 'data' in response.data && response.data.data
      ? response.data.data
      : (response.data as Evaluation);
  },

  /**
   * POST /api/evaluator/assignments/{assignment}/evaluation/submit
   * Envía formalmente la evaluación al comité institucional.
   * La evaluación pasa a 'submitted' y queda bloqueada para edición.
   */
  async submitEvaluation(
    assignmentId: string,
    payload: EvaluationSubmitPayload,
  ): Promise<Evaluation> {
    if (isDemoModeEnabled()) {
      const existing = demoEvaluationsFixture[assignmentId];
      const responses = payload.responses || existing?.responses || [];
      const score = calculateRubricTotal(responses, INSTITUTIONAL_RUBRIC_V1.criteria);
      const suggested = getSuggestedVerdict(score);

      const confirmed: Evaluation = {
        id: existing?.id || `eval-demo-${Date.now()}`,
        assignment_id: assignmentId,
        rubric_id: 'rubric-v1.0-official',
        status: 'submitted',
        calculated_score: score.toFixed(2),
        suggested_verdict: suggested,
        verdict: payload.verdict,
        verdict_justification: payload.verdict_justification || null,
        general_comments: payload.general_comments || null,
        submitted_at: new Date().toISOString(),
        responses,
      };
      demoEvaluationsFixture[assignmentId] = confirmed;

      // Actualizar estado de asignación en demo
      const asg = demoAssignmentsFixture.find((a) => a.id === assignmentId);
      if (asg) {
        asg.status = 'completed';
        asg.completed_at = confirmed.submitted_at;
      }
      return confirmed;
    }

    const response = await api.post<{ data: Evaluation } | Evaluation>(
      `/api/evaluator/assignments/${assignmentId}/evaluation/submit`,
      payload,
    );
    return 'data' in response.data && response.data.data
      ? response.data.data
      : (response.data as Evaluation);
  },

  /**
   * POST /api/proposals/{proposal}/revisions/{revision}/assignments
   * Coordinador asigna dos o más evaluadores a una revisión vigente.
   */
  async assignEvaluators(
    proposalId: string,
    revisionId: string,
    evaluatorIds: string[],
  ): Promise<EvaluationAssignment[]> {
    if (isDemoModeEnabled()) {
      const created: EvaluationAssignment[] = evaluatorIds.map((id, idx) => ({
        id: `asg-demo-${Date.now()}-${idx}`,
        proposal_id: proposalId,
        revision_id: revisionId,
        evaluator_id: id,
        evaluator_name: `Evaluador ${id}`,
        status: 'assigned',
        assigned_at: new Date().toISOString(),
      }));
      demoAssignmentsFixture.push(...created);
      return created;
    }

    const response = await api.post<
      { data: EvaluationAssignment[] } | EvaluationAssignment[]
    >(`/api/proposals/${proposalId}/revisions/${revisionId}/assignments`, {
      evaluator_ids: evaluatorIds,
    });
    if (Array.isArray(response.data)) {
      return response.data;
    }
    return response.data.data || [];
  },

  /**
   * DELETE /api/coordinator/assignments/{assignment}
   * Coordinador cancela una asignación no completada.
   */
  async cancelAssignment(
    assignmentId: string,
    cancellationReason?: string,
  ): Promise<EvaluationAssignment> {
    if (isDemoModeEnabled()) {
      const asg = demoAssignmentsFixture.find((a) => a.id === assignmentId);
      if (!asg) throw new Error('Asignación demo no encontrada.');
      asg.status = 'cancelled';
      asg.cancelled_at = new Date().toISOString();
      asg.cancellation_reason = cancellationReason || 'Cancelada por el coordinador';
      return asg;
    }

    const response = await api.delete<{ data: EvaluationAssignment } | EvaluationAssignment>(
      `/api/coordinator/assignments/${assignmentId}`,
      { data: { cancellation_reason: cancellationReason } },
    );
    return 'data' in response.data && response.data.data
      ? response.data.data
      : (response.data as EvaluationAssignment);
  },

  /**
   * GET /api/proposals/{proposal}/revisions/{revision}/evaluations
   * Coordinador consulta evaluaciones enviadas de una revisión.
   */
  async getRevisionEvaluations(
    proposalId: string,
    revisionId: string,
  ): Promise<Evaluation[]> {
    if (isDemoModeEnabled()) {
      return Object.values(demoEvaluationsFixture).filter(
        (e) => e.status === 'submitted',
      );
    }

    const response = await api.get<{ data: Evaluation[] } | Evaluation[]>(
      `/api/proposals/${proposalId}/revisions/${revisionId}/evaluations`,
    );
    if (Array.isArray(response.data)) {
      return response.data;
    }
    return response.data.data || [];
  },

  /**
   * POST /api/proposals/{proposal}/revisions/{revision}/decision
   * Coordinador emite decisión institucional sobre la revisión.
   */
  async recordCoordinatorDecision(
    proposalId: string,
    revisionId: string,
    payload: CoordinatorDecisionPayload,
  ): Promise<CoordinatorDecision> {
    if (isDemoModeEnabled()) {
      const key = `${proposalId}:${revisionId}`;
      const existing = demoDecisionsFixture[key] || [];
      const newDecision: CoordinatorDecision = {
        id: `dec-demo-${Date.now()}`,
        proposal_id: proposalId,
        revision_id: revisionId,
        coordinator_name: 'Coordinador de Prueba',
        decision: payload.decision,
        observations: payload.observations,
        decision_number: existing.length + 1,
        created_at: new Date().toISOString(),
      };
      existing.push(newDecision);
      demoDecisionsFixture[key] = existing;
      return newDecision;
    }

    const response = await api.post<{ data: CoordinatorDecision } | CoordinatorDecision>(
      `/api/proposals/${proposalId}/revisions/${revisionId}/decision`,
      payload,
    );
    return 'data' in response.data && response.data.data
      ? response.data.data
      : (response.data as CoordinatorDecision);
  },

  /**
   * GET /api/proposals/{proposal}/revisions/{revision}/decisions
   * Consulta el historial completo de decisiones institucionales para una revisión.
   */
  async getCoordinatorDecisions(
    proposalId: string,
    revisionId: string,
  ): Promise<CoordinatorDecision[]> {
    if (isDemoModeEnabled()) {
      const key = `${proposalId}:${revisionId}`;
      return demoDecisionsFixture[key] || [];
    }

    const response = await api.get<{ data: CoordinatorDecision[] } | CoordinatorDecision[]>(
      `/api/proposals/${proposalId}/revisions/${revisionId}/decisions`,
    );
    if (Array.isArray(response.data)) {
      return response.data;
    }
    return response.data.data || [];
  },

  /**
   * GET /api/proposals/{proposal}/feedback
   * Investigador consulta la retroalimentación institucional.
   * Retorna 403 si aún no existe decisión del coordinador.
   */
  async getProposalFeedback(proposalId: string): Promise<PublishedFeedback> {
    if (isDemoModeEnabled()) {
      return {
        proposal_id: proposalId,
        revision_id: 'demo-rev-002',
        coordinator_decision: {
          id: 'dec-demo-301',
          proposal_id: proposalId,
          revision_id: 'demo-rev-002',
          coordinator_name: 'Coordinador Institucional',
          decision: 'favorable',
          observations: 'Propuesta avalada para continuar a fase de ejecución.',
          created_at: '2026-11-23T11:20:00Z',
        },
        evaluations: [
          {
            calculated_score: '88.75',
            suggested_verdict: 'favorable',
            verdict: 'favorable',
            general_comments: 'Excelente rigor técnico y factibilidad.',
            submitted_at: '2026-11-22T16:00:00Z',
            responses: [
              { criterion_name: 'Planteamiento y justificación', score: 4, observations: 'Muy claro' },
              { criterion_name: 'Objetivos y alcance', score: 3, observations: 'Aceptable' },
            ],
          },
        ],
        published_at: '2026-11-23T11:20:00Z',
      };
    }

    const response = await api.get<{ data: PublishedFeedback } | PublishedFeedback>(
      `/api/proposals/${proposalId}/feedback`,
    );
    return 'data' in response.data && response.data.data
      ? response.data.data
      : (response.data as PublishedFeedback);
  },

  // ---------------------------------------------------------------------------
  // Métodos de compatibilidad con vistas previas
  // ---------------------------------------------------------------------------

  async getAssignedReviews(): Promise<AssignedReview[]> {
    const assignments = await this.getEvaluatorAssignments();
    return assignments.map((a) => ({
      reviewId: a.id,
      proposalId: a.proposal?.id || a.proposal_id || a.id,
      proposalCode: a.proposal?.code || 'PROP-PENDING',
      proposalTitle: a.proposal?.title || 'Sin título',
      researchArea: a.proposal?.category || 'General',
      abstract: a.proposal?.description || '',
      principalInvestigatorName: a.proposal?.owner?.name || 'Investigador',
      submissionDate: a.revision?.submitted_at || a.assigned_at || '',
      deadlineDate: a.assigned_at || '',
      status: a.status === 'completed' ? 'completed' : 'pending',
      evaluatorId: a.evaluator_id,
    }));
  },

  async assignEvaluatorToProposal(
    proposalId: string,
    evaluatorId: string,
    _deadlineDate?: string,
  ): Promise<AssignedReview> {
    const assignments = await this.assignEvaluators(proposalId, 'latest', [evaluatorId]);
    const first = assignments[0];
    return {
      reviewId: first?.id || `asg-${Date.now()}`,
      proposalId,
      proposalCode: 'PROP-ASG',
      proposalTitle: 'Propuesta asignada',
      researchArea: 'General',
      abstract: '',
      principalInvestigatorName: 'Investigador',
      submissionDate: new Date().toISOString(),
      deadlineDate: _deadlineDate || '',
      status: 'pending',
      evaluatorId,
    };
  },

  async issueInstitutionalDecision(
    proposalId: string,
    verdict: 'approved' | 'changes_requested' | 'rejected',
    observations: string,
  ): Promise<{ message: string; proposal: Proposal }> {
    const contractDecision: CoordinatorDecisionPayload = {
      decision: verdict === 'approved' ? 'favorable' : verdict === 'rejected' ? 'unfavorable' : 'requires_changes',
      observations,
    };
    await this.recordCoordinatorDecision(proposalId, 'latest', contractDecision);
    return {
      message: 'Resolución institucional registrada en el servidor.',
      proposal: {
        id: proposalId,
        code: 'PROP-RES',
        title: 'Propuesta Dictaminada',
        description: 'Propuesta con dictamen',
        researchArea: 'General',
        principalInvestigator: { id: 'usr-inv', name: 'Investigador', email: 'inv@demo.edu' },
        collaborators: [],
        budget: 100000,
        durationMonths: 12,
        status: verdict === 'approved' ? 'approved' : 'changes_requested',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        coordinatorDecision: {
          coordinatorName: 'Coordinador en turno',
          verdict,
          decidedAt: new Date().toISOString(),
          observations,
        },
      },
    };
  },

  async activateProject(proposalId: string): Promise<{ message: string; projectId: string }> {
    if (isDemoModeEnabled()) {
      return {
        message: '[DEMO] Proyecto activado en entorno de demostración.',
        projectId: `demo-prj-${proposalId}`,
      };
    }

    const response = await api.post<{ message: string; projectId: string }>(
      `/api/coordinator/proposals/${proposalId}/activate`,
    );
    return response.data;
  },
};
