import api from './api';
import { isDemoModeEnabled } from '../config/demoMode';
import type {
  Proposal,
  ProposalCreatePayload,
  ProposalBackendResponse,
  ProposalFeedbackResponse,
  ProposalListResponse,
  ProposalRevision,
  ProposalStatusResponse,
  ProposalUpdatePayload,
} from '../types/proposals';

export interface CreateProposalPayload {
  title: string;
  description: string;
  category?: string;
  researchArea?: string;
  abstract?: string;
  collaborators?: string[];
  budget?: number;
  durationMonths?: number;
  documentFile?: File | null;
  metadata?: Record<string, unknown>;
  status?: 'draft' | 'submitted';
}

// Normalizador de respuestas del backend para compatibilidad de interfaz
function mapBackendProposalToFrontend(p: ProposalBackendResponse | Proposal): Proposal {
  const backendP = p as ProposalBackendResponse;
  const description = backendP.description || (p as Proposal).abstract || '';
  const category = backendP.category || (p as Proposal).researchArea || 'General';
  const meta = backendP.metadata || {};

  return {
    id: String(backendP.id),
    code: (p as Proposal).code || `PROP-${String(backendP.id).slice(0, 8).toUpperCase()}`,
    title: backendP.title,
    description,
    abstract: description,
    category,
    researchArea: category,
    metadata: meta,
    principalInvestigator: (p as Proposal).principalInvestigator || {
      id: backendP.owner?.id || 'session-owner',
      name: backendP.owner?.name || 'Investigador Principal',
      email: backendP.owner?.email || 'investigador@universidad.edu.mx',
    },
    collaborators:
      (p as Proposal).collaborators ||
      (Array.isArray(meta.collaborators) ? (meta.collaborators as string[]) : []),
    budget:
      typeof (p as Proposal).budget === 'number'
        ? (p as Proposal).budget
        : typeof meta.budget === 'number'
        ? (meta.budget as number)
        : 0,
    durationMonths:
      typeof (p as Proposal).durationMonths === 'number'
        ? (p as Proposal).durationMonths
        : typeof meta.durationMonths === 'number'
        ? (meta.durationMonths as number)
        : 12,
    documentFileName: (p as Proposal).documentFileName || (meta.documentFileName as string) || undefined,
    documentFileSize: (p as Proposal).documentFileSize || (meta.documentFileSize as string) || undefined,
    status: backendP.status || 'draft',
    createdAt: backendP.created_at || (p as Proposal).createdAt || new Date().toISOString(),
    updatedAt: backendP.updated_at || (p as Proposal).updatedAt || new Date().toISOString(),
    activeRevisionId: (p as Proposal).activeRevisionId || backendP.revisions?.[0]?.id || undefined,
    revisions: backendP.revisions || (p as Proposal).revisions || [],
    evaluations: (p as Proposal).evaluations || [],
    coordinatorDecision: (p as Proposal).coordinatorDecision,
    assignedEvaluators: (p as Proposal).assignedEvaluators || [],
    feedbackNotes: (p as Proposal).feedbackNotes || [],
  };
}

// Datos de demostración aislados exclusivamente para modo de desarrollo explícito (Demo Mode)
const demoProposalsFixture: Proposal[] = [
  {
    id: 'demo-prop-001',
    code: 'DEMO-2026-001',
    title: '[DEMO] Modelos de Razonamiento Estructurado para Auditoría Automatizada de Requisitos SPM',
    description: 'Investigación demostrativa orientada a reducir tasas de alucinación en trazabilidad de especificaciones SPM utilizando RAG.',
    abstract: 'Investigación demostrativa orientada a reducir tasas de alucinación en trazabilidad de especificaciones SPM utilizando RAG.',
    category: 'Ingeniería de Software e Inteligencia Artificial',
    researchArea: 'Ingeniería de Software e Inteligencia Artificial',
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
    activeRevisionId: 'demo-rev-001',
    revisions: [
      {
        id: 'demo-rev-001',
        proposal_id: 'demo-prop-001',
        revision_number: 1,
        status: 'submitted',
        submitted_at: '2026-11-18T14:30:00Z',
      },
    ],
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
    description: 'Análisis demostrativo de procesamiento distribuido de secuencias genéticas mediante Rust y WebAssembly.',
    abstract: 'Análisis demostrativo de procesamiento distribuido de secuencias genéticas mediante Rust y WebAssembly.',
    category: 'Bioinformática y Cómputo de Alto Rendimiento',
    researchArea: 'Bioinformática y Cómputo de Alto Rendimiento',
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
    activeRevisionId: 'demo-rev-002',
    revisions: [
      {
        id: 'demo-rev-002',
        proposal_id: 'demo-prop-002',
        revision_number: 1,
        status: 'draft',
        submitted_at: null,
      },
    ],
    feedbackNotes: [],
  },
];

export const proposalService = {
  /**
   * 1. Listar propuestas (GET /api/proposals)
   * Contrato: { "data": [], "meta": {} }
   * En producción/modo oficial consulta estrictamente el backend y propaga errores HTTP.
   */
  async getProposals(params?: {
    userEmail?: string;
    isCoordinator?: boolean;
    search?: string;
    status?: string;
    page?: number;
  }): Promise<Proposal[]> {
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

    const response = await api.get<ProposalListResponse | { proposals: Proposal[] }>(
      '/api/proposals',
      { params },
    );

    // Compatibilidad con contrato { data: [] } o legado { proposals: [] }
    const rawList = 'data' in response.data && Array.isArray(response.data.data)
      ? response.data.data
      : 'proposals' in response.data && Array.isArray(response.data.proposals)
      ? response.data.proposals
      : [];

    return rawList.map(mapBackendProposalToFrontend);
  },

  /**
   * 2. Consultar propuesta (GET /api/proposals/{proposal})
   */
  async getProposalById(id: string | number): Promise<Proposal | null> {
    const idStr = String(id);
    if (isDemoModeEnabled()) {
      const found = demoProposalsFixture.find((p) => p.id === idStr);
      return found ? { ...found } : null;
    }

    const response = await api.get<{ data?: ProposalBackendResponse; proposal?: Proposal }>(
      `/api/proposals/${idStr}`,
    );

    const raw = response.data.data || response.data.proposal;
    return raw ? mapBackendProposalToFrontend(raw) : null;
  },

  /**
   * 3. Crear propuesta (POST /api/proposals)
   * Contrato backend:
   * Body: { "title": "...", "description": "...", "category": "...", "metadata": {} }
   * Rol: researcher. El propietario se deriva de la sesión (no enviar UUID de propietario).
   */
  async createProposal(payload: CreateProposalPayload): Promise<Proposal> {
    const description = payload.description || payload.abstract || '';
    const category = payload.category || payload.researchArea || 'General';

    if (isDemoModeEnabled()) {
      const demoProposal: Proposal = {
        id: `demo-prop-${Date.now()}`,
        code: `DEMO-2026-${String(demoProposalsFixture.length + 1).padStart(3, '0')}`,
        title: `[DEMO] ${payload.title}`,
        description,
        abstract: description,
        category,
        researchArea: category,
        principalInvestigator: {
          id: 'usr-inv-demo',
          name: 'Investigador Principal',
          email: 'investigador@universidad.edu.mx',
        },
        collaborators: payload.collaborators || [],
        budget: payload.budget || 0,
        durationMonths: payload.durationMonths || 12,
        documentFileName: payload.documentFile?.name || 'documento_propuesta.pdf',
        documentFileSize: payload.documentFile
          ? `${(payload.documentFile.size / (1024 * 1024)).toFixed(1)} MB`
          : '1.2 MB',
        status: payload.status || 'draft',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        activeRevisionId: `demo-rev-${Date.now()}`,
        revisions: [],
        assignedEvaluators: [],
        feedbackNotes: [],
      };
      demoProposalsFixture.unshift(demoProposal);
      return demoProposal;
    }

    // Preparar el cuerpo JSON estricto según la Sección 3 del contrato
    const requestBody: ProposalCreatePayload = {
      title: payload.title,
      description,
      category,
      metadata: {
        ...(payload.metadata || {}),
        collaborators: payload.collaborators || [],
        budget: payload.budget,
        durationMonths: payload.durationMonths,
      },
    };

    const response = await api.post<{ data?: ProposalBackendResponse; proposal?: Proposal }>(
      '/api/proposals',
      requestBody,
    );

    const raw = response.data.data || response.data.proposal;
    if (!raw) {
      throw new Error('El backend no retornó los datos de la propuesta creada.');
    }
    return mapBackendProposalToFrontend(raw);
  },

  /**
   * 4. Editar borrador (PATCH /api/proposals/{proposal})
   * Contrato backend: PATCH con campos editables en JSON.
   */
  async updateProposal(
    id: string | number,
    payload: ProposalUpdatePayload | Partial<CreateProposalPayload>,
  ): Promise<Proposal> {
    const idStr = String(id);
    if (isDemoModeEnabled()) {
      const index = demoProposalsFixture.findIndex((p) => p.id === idStr);
      if (index === -1) {
        throw new Error('Propuesta no encontrada en modo demo.');
      }
      const existing = demoProposalsFixture[index];
      const desc = payload.description || ('abstract' in payload ? payload.abstract : undefined) || existing.description;
      const cat = payload.category || ('researchArea' in payload ? payload.researchArea : undefined) || existing.category;

      const updated: Proposal = {
        ...existing,
        title: payload.title ?? existing.title,
        description: desc,
        abstract: desc,
        category: cat,
        researchArea: cat || existing.researchArea,
        collaborators: ('collaborators' in payload ? payload.collaborators : undefined) ?? existing.collaborators,
        budget: ('budget' in payload ? payload.budget : undefined) ?? existing.budget,
        durationMonths: ('durationMonths' in payload ? payload.durationMonths : undefined) ?? existing.durationMonths,
        updatedAt: new Date().toISOString(),
      };
      demoProposalsFixture[index] = updated;
      return updated;
    }

    const patchBody: ProposalUpdatePayload = {
      ...(payload.title ? { title: payload.title } : {}),
      ...(payload.description ? { description: payload.description } : {}),
      ...(payload.category ? { category: payload.category } : {}),
      ...(payload.metadata ? { metadata: payload.metadata } : {}),
    };

    const response = await api.patch<{ data?: ProposalBackendResponse; proposal?: Proposal }>(
      `/api/proposals/${idStr}`,
      patchBody,
    );

    const raw = response.data.data || response.data.proposal;
    if (!raw) {
      throw new Error('El backend no retornó los datos actualizados.');
    }
    return mapBackendProposalToFrontend(raw);
  },

  /**
   * 5. Gestionar revisiones (Sección 5 del contrato)
   */
  async getRevisions(proposalId: string | number): Promise<ProposalRevision[]> {
    const idStr = String(proposalId);
    if (isDemoModeEnabled()) {
      const found = demoProposalsFixture.find((p) => p.id === idStr);
      return found?.revisions || [];
    }

    const response = await api.get<{ data: ProposalRevision[] }>(
      `/api/proposals/${idStr}/revisions`,
    );
    return response.data.data || [];
  },

  async createRevision(
    proposalId: string | number,
    data?: { metadata?: Record<string, unknown> },
  ): Promise<ProposalRevision> {
    const idStr = String(proposalId);
    if (isDemoModeEnabled()) {
      const newRev: ProposalRevision = {
        id: `demo-rev-${Date.now()}`,
        proposal_id: idStr,
        status: 'draft',
        created_at: new Date().toISOString(),
      };
      return newRev;
    }

    const response = await api.post<{ data: ProposalRevision }>(
      `/api/proposals/${idStr}/revisions`,
      data || {},
    );
    return response.data.data;
  },

  /**
   * 6. Enviar propuesta/revisión a evaluación (Sección 6 del contrato)
   * Ruta: POST /api/proposals/{proposal}/revisions/{revision}/submit
   */
  async submitProposal(
    proposalId: string | number,
    revisionId?: string | number,
  ): Promise<Proposal> {
    const idStr = String(proposalId);

    if (isDemoModeEnabled()) {
      const index = demoProposalsFixture.findIndex((p) => p.id === idStr);
      if (index === -1) {
        throw new Error('Propuesta de demostración no encontrada.');
      }
      demoProposalsFixture[index].status = 'submitted';
      demoProposalsFixture[index].updatedAt = new Date().toISOString();
      return { ...demoProposalsFixture[index] };
    }

    // Si cuenta con revisionId, utiliza la ruta formal de revisiones
    const targetUrl = revisionId
      ? `/api/proposals/${idStr}/revisions/${String(revisionId)}/submit`
      : `/api/proposals/${idStr}/submit`;

    const response = await api.post<{ data?: ProposalBackendResponse; proposal?: Proposal }>(
      targetUrl,
    );

    const raw = response.data.data || response.data.proposal;
    if (!raw) {
      throw new Error('El backend no retornó los datos de la propuesta enviada.');
    }
    return mapBackendProposalToFrontend(raw);
  },

  /**
   * 7. Consultar estado (GET /api/proposals/{proposal}/status)
   */
  async getProposalStatus(proposalId: string | number): Promise<ProposalStatusResponse> {
    const idStr = String(proposalId);
    if (isDemoModeEnabled()) {
      const p = demoProposalsFixture.find((item) => item.id === idStr);
      return {
        proposal_status: p?.status || 'draft',
        revision_status: p?.status || 'draft',
        revision_id: p?.activeRevisionId,
        submitted_at: p?.status === 'submitted' ? p.updatedAt : null,
      };
    }

    const response = await api.get<ProposalStatusResponse>(
      `/api/proposals/${idStr}/status`,
    );
    return response.data;
  },

  /**
   * 8. Consultar observaciones y retroalimentación (GET /api/proposals/{proposal}/feedback)
   */
  async getProposalFeedback(
    proposalId: string | number,
    revisionId?: string | number,
  ): Promise<ProposalFeedbackResponse> {
    const idStr = String(proposalId);
    if (isDemoModeEnabled()) {
      const p = demoProposalsFixture.find((item) => item.id === idStr);
      return {
        revision_id: p?.activeRevisionId || 'demo-rev',
        feedback: (p?.feedbackNotes || []).map((note) => ({
          author: note.author,
          role: note.role,
          date: note.date,
          comments: note.comment,
          decision: note.decision,
        })),
      };
    }

    const response = await api.get<ProposalFeedbackResponse>(
      `/api/proposals/${idStr}/feedback`,
      { params: revisionId ? { revision_id: String(revisionId) } : undefined },
    );
    return response.data;
  },

  /**
   * Eliminar borrador (DELETE /api/proposals/{proposal})
   */
  async deleteProposal(id: string | number): Promise<void> {
    const idStr = String(id);
    if (isDemoModeEnabled()) {
      const index = demoProposalsFixture.findIndex((p) => p.id === idStr);
      if (index !== -1) {
        demoProposalsFixture.splice(index, 1);
      }
      return;
    }

    await api.delete(`/api/proposals/${idStr}`);
  },
};
