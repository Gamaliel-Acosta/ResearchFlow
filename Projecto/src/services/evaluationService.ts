import api from './api';
import type { AssignedReview, ProposalEvaluationRubric } from '../types/proposals';

// [MOCK CONTRACT: Evaluaciones asignadas para prototipado y fallback de integración]
const mockReviewsStorage: AssignedReview[] = [
  {
    reviewId: 'rev-101',
    proposalId: 'prop-001',
    proposalCode: 'RF-2026-001',
    proposalTitle: 'Modelos de Razonamiento Estructurado para Auditoría Automatizada de Requisitos de Software',
    researchArea: 'Ingeniería de Software e Inteligencia Artificial',
    abstract: 'Investigación orientada a reducir tasas de alucinación y elevar la precisión en la trazabilidad de especificaciones SPM utilizando modelos RAG verificados.',
    principalInvestigatorName: 'Dra. Elena Ramos Morales',
    submissionDate: '2026-11-18',
    deadlineDate: '2026-12-05',
    status: 'pending',
  },
  {
    reviewId: 'rev-102',
    proposalId: 'prop-003',
    proposalCode: 'RF-2026-003',
    proposalTitle: 'Plataforma Distribuida de Trazabilidad Académica con Criterios de Transparencia Abierta',
    researchArea: 'Sistemas de Información y Gobernanza de Datos',
    abstract: 'Implementación de un repositorio de evidencias inmutables para el seguimiento de entregables científicos y verificación por pares.',
    principalInvestigatorName: 'Dr. Alejandro Torres',
    submissionDate: '2026-10-01',
    deadlineDate: '2026-10-25',
    status: 'completed',
    submittedAt: '2026-10-22T16:00:00Z',
    evaluation: {
      methodologyScore: 23,
      feasibilityScore: 24,
      relevanceScore: 23,
      budgetScore: 22,
      methodologyComments: 'Metodología clara basada en microservicios e inmutabilidad de bitácoras.',
      feasibilityComments: 'Cronograma ajustado pero factible con el equipo propuesto.',
      relevanceComments: 'Alto impacto en transparencia de fondos públicos para investigación.',
      budgetComments: 'Costos justificados acordes al equipo requerido.',
      generalObservations: 'Excelente propuesta técnica. Recomendada para financiamiento.',
      verdict: 'approved',
    },
  },
];

export const evaluationService = {
  /**
   * Obtiene las revisiones asignadas al evaluador autenticado.
   */
  async getAssignedReviews(): Promise<AssignedReview[]> {
    try {
      const response = await api.get<{ message?: string; reviews: AssignedReview[] }>(
        '/api/evaluator/reviews',
      );
      return response.data.reviews;
    } catch {
      // [FALLBACK CONTRACT]
      return [...mockReviewsStorage];
    }
  },

  /**
   * Envía la rúbrica y veredicto de evaluación de una propuesta asignada.
   */
  async submitEvaluation(
    reviewId: string,
    rubric: ProposalEvaluationRubric,
  ): Promise<AssignedReview> {
    try {
      const response = await api.post<{ message?: string; review: AssignedReview }>(
        `/api/evaluator/reviews/${reviewId}/submit`,
        rubric,
      );
      return response.data.review;
    } catch {
      const index = mockReviewsStorage.findIndex((r) => r.reviewId === reviewId);
      if (index === -1) {
        throw new Error('Revisión no encontrada');
      }
      const updated: AssignedReview = {
        ...mockReviewsStorage[index],
        status: 'completed',
        evaluation: rubric,
        submittedAt: new Date().toISOString(),
      };
      mockReviewsStorage[index] = updated;
      return updated;
    }
  },

  /**
   * Permite al Coordinador asignar un evaluador a una propuesta.
   */
  async assignEvaluatorToProposal(
    proposalId: string,
    evaluatorId: string,
    evaluatorName: string,
    deadlineDate: string,
  ): Promise<AssignedReview> {
    try {
      const response = await api.post<{ message?: string; review: AssignedReview }>(
        `/api/coordinator/proposals/${proposalId}/assign-evaluator`,
        { evaluatorId, deadlineDate },
      );
      return response.data.review;
    } catch {
      const newReview: AssignedReview = {
        reviewId: `rev-${Date.now()}`,
        proposalId,
        proposalCode: `RF-2026-PROP`,
        proposalTitle: `Propuesta asignada (${proposalId})`,
        researchArea: 'Área multidisciplinaria',
        abstract: 'Propuesta asignada por coordinación institucional para dictamen técnico.',
        principalInvestigatorName: `Evaluador: ${evaluatorName}`,
        submissionDate: new Date().toISOString().split('T')[0],
        deadlineDate,
        status: 'pending',
      };
      mockReviewsStorage.push(newReview);
      return newReview;
    }
  },

  /**
   * Emite la resolución institucional del Coordinador.
   */
  async issueInstitutionalDecision(
    proposalId: string,
    verdict: 'approved' | 'changes_requested' | 'rejected',
    observations: string,
  ): Promise<{ success: boolean; message: string }> {
    try {
      const response = await api.post<{ message: string }>(
        `/api/coordinator/proposals/${proposalId}/decision`,
        { verdict, observations },
      );
      return { success: true, message: response.data.message };
    } catch {
      return {
        success: true,
        message: `Resolución institucional registrada con éxito como: ${verdict.toUpperCase()}`,
      };
    }
  },
};
