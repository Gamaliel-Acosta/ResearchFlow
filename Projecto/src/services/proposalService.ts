import api from './api';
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

// [MOCK CONTRACT: Almacén local en memoria para prototipado y fallback cuando el backend aún no exponga el endpoint]
const mockProposalsStorage: Proposal[] = [
  {
    id: 'prop-001',
    code: 'RF-2026-001',
    title: 'Modelos de Razonamiento Estructurado para Auditoría Automatizada de Requisitos de Software',
    researchArea: 'Ingeniería de Software e Inteligencia Artificial',
    abstract: 'Investigación orientada a reducir tasas de alucinación y elevar la precisión en la trazabilidad de especificaciones SPM utilizando modelos RAG verificados.',
    principalInvestigator: {
      id: 'usr-inv-1',
      name: 'Dra. Elena Ramos Morales',
      email: 'elena.ramos@investigacion.edu.mx',
    },
    collaborators: ['Carlos Méndez (Estudiante)', 'Lucía Fernández (Investigadora adjunta)'],
    budget: 185000,
    durationMonths: 12,
    documentFileName: 'Propuesta_Tecnica_RF_001.pdf',
    documentFileSize: '2.4 MB',
    status: 'submitted',
    createdAt: '2026-11-15T10:00:00Z',
    updatedAt: '2026-11-18T14:30:00Z',
    assignedEvaluators: [
      { id: 'eval-1', name: 'Dr. Roberto Vargas', status: 'pending' },
      { id: 'eval-2', name: 'Dra. Sofía Castillo', status: 'pending' },
    ],
    feedbackNotes: [],
  },
  {
    id: 'prop-002',
    code: 'RF-2026-002',
    title: 'Optimización de Memoria en Arquitecturas de Microservicios para Datos Genómicos',
    researchArea: 'Bioinformática y Cómputo de Alto Rendimiento',
    abstract: 'Análisis de cuellos de botella en el procesamiento distribuido de secuencias genéticas mediante Rust y WebAssembly en contenedores ligeros.',
    principalInvestigator: {
      id: 'usr-inv-1',
      name: 'Dra. Elena Ramos Morales',
      email: 'elena.ramos@investigacion.edu.mx',
    },
    collaborators: ['Manuel Ríos (Estudiante de Posgrado)'],
    budget: 95000,
    durationMonths: 6,
    documentFileName: 'Borrador_Genomica_2026.pdf',
    documentFileSize: '1.8 MB',
    status: 'draft',
    createdAt: '2026-11-20T08:15:00Z',
    updatedAt: '2026-11-22T17:00:00Z',
    feedbackNotes: [],
  },
  {
    id: 'prop-003',
    code: 'RF-2026-003',
    title: 'Plataforma Distribuida de Trazabilidad Académica con Criterios de Transparencia Abierta',
    researchArea: 'Sistemas de Información y Gobernanza de Datos',
    abstract: 'Implementación de un repositorio de evidencias inmutables para el seguimiento de entregables científicos y verificación por pares.',
    principalInvestigator: {
      id: 'usr-inv-2',
      name: 'Dr. Alejandro Torres',
      email: 'alejandro.torres@investigacion.edu.mx',
    },
    collaborators: ['Ana Valenzuela', 'Dra. Elena Ramos Morales'],
    budget: 240000,
    durationMonths: 18,
    documentFileName: 'Trazabilidad_Academica_RF003.pdf',
    documentFileSize: '3.1 MB',
    status: 'approved',
    createdAt: '2026-10-01T09:00:00Z',
    updatedAt: '2026-11-10T12:00:00Z',
    feedbackNotes: [
      {
        author: 'Comité Institucional de Investigación',
        role: 'Coordinación',
        date: '2026-11-10',
        comment: 'Propuesta aprobada con puntaje promedio de 92/100. Se autoriza inicio de actividades y liberación del primer hito.',
        decision: 'approved',
      },
    ],
  },
];

export const proposalService = {
  /**
   * Obtiene la lista de propuestas.
   * Filtra en frontend si se especifica el investigador o rol.
   */
  async getProposals(params?: { userEmail?: string; isCoordinator?: boolean }): Promise<Proposal[]> {
    try {
      const response = await api.get<{ message?: string; proposals: Proposal[] }>('/api/proposals');
      return response.data.proposals;
    } catch {
      // [FALLBACK CONTRACT]: mientras el backend no cuente con la ruta /api/proposals
      let result = [...mockProposalsStorage];
      if (params && !params.isCoordinator && params.userEmail) {
        result = result.filter(
          (p) =>
            p.principalInvestigator.email.toLowerCase() === params.userEmail?.toLowerCase() ||
            p.collaborators.some((c) => c.toLowerCase().includes(params.userEmail?.toLowerCase() || '')),
        );
      }
      return result;
    }
  },

  /**
   * Obtiene el detalle de una propuesta por ID.
   */
  async getProposalById(id: string): Promise<Proposal | null> {
    try {
      const response = await api.get<{ message?: string; proposal: Proposal }>(`/api/proposals/${id}`);
      return response.data.proposal;
    } catch {
      const found = mockProposalsStorage.find((p) => p.id === id);
      return found ? { ...found } : null;
    }
  },

  /**
   * Crea una nueva propuesta técnica (en borrador o enviada).
   */
  async createProposal(
    payload: CreateProposalPayload,
    author: { id: string; name: string; email: string },
  ): Promise<Proposal> {
    try {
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
    } catch {
      // Fallback local mock
      const newCode = `RF-2026-${String(mockProposalsStorage.length + 1).padStart(3, '0')}`;
      const newProposal: Proposal = {
        id: `prop-${Date.now()}`,
        code: newCode,
        title: payload.title,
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
      mockProposalsStorage.unshift(newProposal);
      return newProposal;
    }
  },

  /**
   * Actualiza una propuesta existente (solo permitido si está en borrador o cambios requeridos).
   */
  async updateProposal(id: string, payload: Partial<CreateProposalPayload>): Promise<Proposal> {
    try {
      const response = await api.put<{ message?: string; proposal: Proposal }>(
        `/api/proposals/${id}`,
        payload,
      );
      return response.data.proposal;
    } catch {
      const index = mockProposalsStorage.findIndex((p) => p.id === id);
      if (index === -1) {
        throw new Error('Propuesta no encontrada');
      }
      const existing = mockProposalsStorage[index];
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
      mockProposalsStorage[index] = updated;
      return updated;
    }
  },

  /**
   * Cambia el estado de una propuesta a enviada (submitted).
   */
  async submitProposal(id: string): Promise<Proposal> {
    try {
      const response = await api.post<{ message?: string; proposal: Proposal }>(
        `/api/proposals/${id}/submit`,
      );
      return response.data.proposal;
    } catch {
      const index = mockProposalsStorage.findIndex((p) => p.id === id);
      if (index === -1) {
        throw new Error('Propuesta no encontrada');
      }
      mockProposalsStorage[index].status = 'submitted';
      mockProposalsStorage[index].updatedAt = new Date().toISOString();
      return { ...mockProposalsStorage[index] };
    }
  },

  /**
   * Elimina un borrador de propuesta.
   */
  async deleteProposal(id: string): Promise<void> {
    try {
      await api.delete(`/api/proposals/${id}`);
    } catch {
      const index = mockProposalsStorage.findIndex((p) => p.id === id);
      if (index !== -1) {
        mockProposalsStorage.splice(index, 1);
      }
    }
  },
};
