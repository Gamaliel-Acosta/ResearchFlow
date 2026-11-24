import api from './api';
import { isDemoModeEnabled } from '../config/demoMode';
import type { Proposal } from '../types/proposals';

export interface CreateProposalPayload {
  title: string;
  researchArea: string;
  abstract: string;
  collaborators: string[];
  budget: number;
  durationMonths: number;
  documentFile?: File | null;
  status?: 'draft' | 'submitted';
}

// Datos de demostración aislados exclusivamente para modo de desarrollo explícito (Demo Mode)
const demoProposalsFixture: Proposal[] = [
  {
    id: 'demo-prop-001',
    code: 'DEMO-2026-001',
    title: '[DEMO] Modelos de Razonamiento Estructurado para Auditoría Automatizada de Requisitos SPM',
    researchArea: 'Ingeniería de Software e Inteligencia Artificial',
    abstract: 'Investigación demostrativa orientada a reducir tasas de alucinación en trazabilidad de especificaciones SPM utilizando RAG.',
    principalInvestigator: {
      id: 'usr-inv-demo',
      name: 'Dra. Elena Ramos Morales',
      email: 'elena.ramos@investigacion.edu.mx',
    },
    collaborators: ['Carlos Méndez (Estudiante)', 'Lucía Fernández (Investigadora adjunta)'],
    budget: 185000,
    durationMonths: 12,
    documentFileName: 'Propuesta_Tecnica_Demo_001.pdf',
    documentFileSize: '2.4 MB',
    status: 'submitted',
    createdAt: '2026-11-15T10:00:00Z',
    updatedAt: '2026-11-18T14:30:00Z',
    assignedEvaluators: [
      { id: 'eval-1', name: 'Dr. Roberto Vargas', status: 'completed', score: 90 },
      { id: 'eval-2', name: 'Dra. Sofía Castillo', status: 'completed', score: 88 },
    ],
    feedbackNotes: [],
  },
  {
    id: 'demo-prop-002',
    code: 'DEMO-2026-002',
    title: '[DEMO] Optimización de Memoria en Microservicios para Datos Genómicos',
    researchArea: 'Bioinformática y Cómputo de Alto Rendimiento',
    abstract: 'Análisis demostrativo de procesamiento distribuido de secuencias genéticas mediante Rust y WebAssembly.',
    principalInvestigator: {
      id: 'usr-inv-demo',
      name: 'Dra. Elena Ramos Morales',
      email: 'elena.ramos@investigacion.edu.mx',
    },
    collaborators: ['Manuel Ríos (Estudiante de Posgrado)'],
    budget: 95000,
    durationMonths: 6,
    documentFileName: 'Borrador_Genomica_Demo.pdf',
    documentFileSize: '1.8 MB',
    status: 'draft',
    createdAt: '2026-11-20T08:15:00Z',
    updatedAt: '2026-11-22T17:00:00Z',
    feedbackNotes: [],
  },
];

export const proposalService = {
  /**
   * Obtiene la lista de propuestas.
   * En producción/modo oficial consulta estrictamente el backend.
   * Si falla la petición HTTP, propaga el error (no retorna datos simulados silenciosos).
   */
  async getProposals(params?: { userEmail?: string; isCoordinator?: boolean }): Promise<Proposal[]> {
    if (isDemoModeEnabled()) {
      let result = [...demoProposalsFixture];
      if (params && !params.isCoordinator && params.userEmail) {
        result = result.filter(
          (p) =>
            p.principalInvestigator.email.toLowerCase() === params.userEmail?.toLowerCase() ||
            p.collaborators.some((c) =>
              c.toLowerCase().includes(params.userEmail?.toLowerCase() || ''),
            ),
        );
      }
      return result;
    }

    const response = await api.get<{ message?: string; proposals: Proposal[] }>(
      '/api/proposals',
    );
    return response.data.proposals;
  },

  /**
   * Obtiene el detalle de una propuesta por ID.
   * Propaga errores reales del backend (404, 500, etc.).
   */
  async getProposalById(id: string): Promise<Proposal | null> {
    if (isDemoModeEnabled()) {
      const found = demoProposalsFixture.find((p) => p.id === id);
      return found ? { ...found } : null;
    }

    const response = await api.get<{ message?: string; proposal: Proposal }>(
      `/api/proposals/${id}`,
    );
    return response.data.proposal;
  },

  /**
   * Crea una nueva propuesta técnica (en borrador o enviada).
   * Requiere confirmación real del servidor backend; nunca simula persistencia en producción.
   */
  async createProposal(
    payload: CreateProposalPayload,
    author: { id: string; name: string; email: string },
  ): Promise<Proposal> {
    if (isDemoModeEnabled()) {
      const demoProposal: Proposal = {
        id: `demo-prop-${Date.now()}`,
        code: `DEMO-2026-${String(demoProposalsFixture.length + 1).padStart(3, '0')}`,
        title: `[DEMO] ${payload.title}`,
        researchArea: payload.researchArea,
        abstract: payload.abstract,
        principalInvestigator: author,
        collaborators: payload.collaborators,
        budget: payload.budget,
        durationMonths: payload.durationMonths,
        documentFileName: payload.documentFile?.name || 'documento_propuesta.pdf',
        documentFileSize: payload.documentFile
          ? `${(payload.documentFile.size / (1024 * 1024)).toFixed(1)} MB`
          : '1.2 MB',
        status: payload.status || 'draft',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        assignedEvaluators: [],
        feedbackNotes: [],
      };
      demoProposalsFixture.unshift(demoProposal);
      return demoProposal;
    }

    const formData = new FormData();
    formData.append('title', payload.title);
    formData.append('researchArea', payload.researchArea);
    formData.append('abstract', payload.abstract);
    formData.append('collaborators', JSON.stringify(payload.collaborators));
    formData.append('budget', String(payload.budget));
    formData.append('durationMonths', String(payload.durationMonths));
    formData.append('status', payload.status || 'draft');
    if (payload.documentFile) {
      formData.append('document', payload.documentFile);
    }

    const response = await api.post<{ message?: string; proposal: Proposal }>(
      '/api/proposals',
      formData,
      { headers: { 'Content-Type': 'multipart/form-data' } },
    );
    return response.data.proposal;
  },

  /**
   * Actualiza una propuesta existente.
   */
  async updateProposal(
    id: string,
    payload: Partial<CreateProposalPayload>,
  ): Promise<Proposal> {
    if (isDemoModeEnabled()) {
      const index = demoProposalsFixture.findIndex((p) => p.id === id);
      if (index === -1) {
        throw new Error('Propuesta no encontrada en modo demo.');
      }
      const existing = demoProposalsFixture[index];
      const updated: Proposal = {
        ...existing,
        title: payload.title ?? existing.title,
        researchArea: payload.researchArea ?? existing.researchArea,
        abstract: payload.abstract ?? existing.abstract,
        collaborators: payload.collaborators ?? existing.collaborators,
        budget: payload.budget ?? existing.budget,
        durationMonths: payload.durationMonths ?? existing.durationMonths,
        documentFileName: payload.documentFile?.name ?? existing.documentFileName,
        updatedAt: new Date().toISOString(),
      };
      demoProposalsFixture[index] = updated;
      return updated;
    }

    const response = await api.put<{ message?: string; proposal: Proposal }>(
      `/api/proposals/${id}`,
      payload,
    );
    return response.data.proposal;
  },

  /**
   * Envía formalmente una propuesta a evaluación institucional.
   * Operación institucional crítica: no genera confirmación artificial si el backend no respondió.
   */
  async submitProposal(id: string): Promise<Proposal> {
    if (isDemoModeEnabled()) {
      const index = demoProposalsFixture.findIndex((p) => p.id === id);
      if (index === -1) {
        throw new Error('Propuesta de demostración no encontrada.');
      }
      demoProposalsFixture[index].status = 'submitted';
      demoProposalsFixture[index].updatedAt = new Date().toISOString();
      return { ...demoProposalsFixture[index] };
    }

    const response = await api.post<{ message?: string; proposal: Proposal }>(
      `/api/proposals/${id}/submit`,
    );
    return response.data.proposal;
  },

  /**
   * Elimina un borrador de propuesta.
   */
  async deleteProposal(id: string): Promise<void> {
    if (isDemoModeEnabled()) {
      const index = demoProposalsFixture.findIndex((p) => p.id === id);
      if (index !== -1) {
        demoProposalsFixture.splice(index, 1);
      }
      return;
    }

    await api.delete(`/api/proposals/${id}`);
  },
};
