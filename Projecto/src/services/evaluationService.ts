import api from './api';
import { isDemoModeEnabled } from '../config/demoMode';
import type { AssignedReview, Proposal, ProposalEvaluationRubric } from '../types/proposals';

// Revisiones demostrativas exclusivamente para modo de desarrollo explícito (Demo Mode)
const demoReviewsFixture: AssignedReview[] = [
  {
    reviewId: 'demo-rev-101',
    proposalId: 'demo-prop-001',
    proposalCode: 'DEMO-2026-001',
    proposalTitle: '[DEMO] Modelos de Razonamiento Estructurado para Auditoría Automatizada de Requisitos SPM',
    researchArea: 'Ingeniería de Software e Inteligencia Artificial',
    abstract: 'Investigación demostrativa orientada a reducir tasas de alucinación y elevar la precisión en trazabilidad.',
    principalInvestigatorName: 'Dra. Elena Ramos Morales',
    submissionDate: '2026-11-18',
    deadlineDate: '2026-12-05',
    status: 'pending',
    evaluatorId: 'eval-demo-1',
  },
];

export const evaluationService = {
  /**
   * Obtiene las revisiones asignadas al evaluador autenticado.
   * En modo oficial consulta estrictamente el backend; propaga errores de conexión o HTTP.
   */
  async getAssignedReviews(): Promise<AssignedReview[]> {
    if (isDemoModeEnabled()) {
      return [...demoReviewsFixture];
    }

    const response = await api.get<{ message?: string; reviews: AssignedReview[] }>(
      '/api/evaluator/reviews',
    );
    return response.data.reviews;
  },

  /**
   * Envía la rúbrica y veredicto de evaluación de una propuesta asignada.
   * Operación institucional: requiere respuesta exitosa confirmada por el backend.
   */
  async submitEvaluation(
    reviewId: string,
    rubric: ProposalEvaluationRubric,
  ): Promise<AssignedReview> {
    if (isDemoModeEnabled()) {
      const index = demoReviewsFixture.findIndex((r) => r.reviewId === reviewId);
      if (index === -1) {
        throw new Error('Revisión de demostración no encontrada.');
      }
      const updated: AssignedReview = {
        ...demoReviewsFixture[index],
        status: 'completed',
        evaluation: rubric,
        submittedAt: new Date().toISOString(),
      };
      demoReviewsFixture[index] = updated;
      return updated;
    }

    const response = await api.post<{ message?: string; review: AssignedReview }>(
      `/api/evaluator/reviews/${reviewId}/submit`,
      rubric,
    );
    return response.data.review;
  },

  /**
   * Permite al Coordinador asignar un evaluador a una propuesta.
   * Requiere confirmación real del backend; nunca simula éxito si la petición falla.
   */
  async assignEvaluatorToProposal(
    proposalId: string,
    evaluatorId: string,
    deadlineDate: string,
  ): Promise<AssignedReview> {
    if (isDemoModeEnabled()) {
      const newReview: AssignedReview = {
        reviewId: `demo-rev-${Date.now()}`,
        proposalId,
        proposalCode: 'DEMO-PROP',
        proposalTitle: `[DEMO] Propuesta Asignada (${proposalId})`,
        researchArea: 'Área demostrativa',
        abstract: 'Asignación demostrativa de evaluador.',
        principalInvestigatorName: 'Investigador Principal',
        submissionDate: new Date().toISOString().split('T')[0],
        deadlineDate,
        status: 'pending',
        evaluatorId,
      };
      demoReviewsFixture.push(newReview);
      return newReview;
    }

    const response = await api.post<{ message?: string; review: AssignedReview }>(
      `/api/coordinator/proposals/${proposalId}/assign-evaluator`,
      { evaluatorId, deadlineDate },
    );
    return response.data.review;
  },

  /**
   * Emite la resolución institucional del Coordinador.
   * No devuelve respuestas artificiales: propaga errores HTTP si el backend no procesa la resolución.
   */
  async issueInstitutionalDecision(
    proposalId: string,
    verdict: 'approved' | 'changes_requested' | 'rejected',
    observations: string,
  ): Promise<{ message: string; proposal: Proposal }> {
    if (isDemoModeEnabled()) {
      return {
        message: `[DEMO] Resolución registrada como ${verdict.toUpperCase()}. (Sin confirmación de backend)`,
        proposal: {
          id: proposalId,
          code: 'DEMO-RES',
          title: 'Propuesta en modo demo',
          description: 'Resumen demo',
          researchArea: 'General',
          abstract: 'Resumen demo',
          principalInvestigator: { id: 'usr-demo', name: 'Investigador', email: 'inv@demo.edu' },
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
    }

    const response = await api.post<{ message: string; proposal: Proposal }>(
      `/api/coordinator/proposals/${proposalId}/decision`,
      { verdict, observations },
    );
    return response.data;
  },

  /**
   * Activa un proyecto institucional conforme a la regla BR-01.
   * Operación institucional crítica: sólo el backend puede autorizar y persistir la activación.
   */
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
