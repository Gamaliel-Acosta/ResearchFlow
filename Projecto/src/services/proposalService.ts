import api from './api';
import { isDemoModeEnabled } from '../config/demoMode';
import type {
  Proposal,
  ProposalCreatePayload,
  ProposalBackendResponse,
  ProposalListResponse,
  ProposalRevision,
  ProposalRevisionResource,
  ProposalDocument,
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
      id: backendP.owner?.id || backendP.researcher_id || '',
      name: backendP.owner?.name || 'Investigador Principal',
      email: backendP.owner?.email || '',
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
    activeRevisionId:
      backendP.current_revision_id ||
      backendP.current_revision?.id ||
      (p as Proposal).activeRevisionId ||
      backendP.revisions?.[0]?.id ||
      undefined,
    activeRevisionNumber:
      backendP.current_revision?.revision_number ||
      (p as Proposal).activeRevisionNumber ||
      backendP.revisions?.[0]?.revision_number,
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
        parent_revision_id: null,
        revision_number: 1,
        title: '[DEMO] Modelos de Razonamiento Estructurado para Auditoría Automatizada de Requisitos SPM',
        description: 'Investigación demostrativa orientada a reducir tasas de alucinación en trazabilidad de especificaciones SPM utilizando RAG.',
        category: 'Ingeniería de Software e Inteligencia Artificial',
        metadata: null,
        status: 'submitted',
        submitted_at: '2026-11-18T14:30:00Z',
        created_at: '2026-11-15T10:00:00Z',
        updated_at: '2026-11-18T14:30:00Z',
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
        parent_revision_id: null,
        revision_number: 1,
        title: '[DEMO] Optimización de Memoria en Microservicios para Datos Genómicos',
        description: 'Análisis demostrativo de procesamiento distribuido de secuencias genéticas mediante Rust y WebAssembly.',
        category: 'Bioinformática y Cómputo de Alto Rendimiento',
        metadata: null,
        status: 'draft',
        submitted_at: null,
        created_at: '2026-11-20T08:15:00Z',
        updated_at: '2026-11-22T17:00:00Z',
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
  }, useDemoMode = isDemoModeEnabled()): Promise<Proposal[]> {
    if (useDemoMode) {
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
  async createProposal(
    payload: CreateProposalPayload,
    useDemoMode = isDemoModeEnabled(),
  ): Promise<Proposal> {
    const description = payload.description || payload.abstract || '';
    const category = payload.category || payload.researchArea || 'General';

    if (useDemoMode) {
      const createdAt = new Date().toISOString();
      const proposalId = `demo-prop-${Date.now()}`;
      const revisionId = `demo-rev-${Date.now()}`;
      const revision: ProposalRevision = {
        id: revisionId,
        proposal_id: proposalId,
        parent_revision_id: null,
        revision_number: 1,
        title: payload.title,
        description,
        category,
        metadata: payload.metadata || null,
        status: 'draft',
        submitted_at: null,
        created_at: createdAt,
        updated_at: createdAt,
      };
      const demoProposal: Proposal = {
        id: proposalId,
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
        ...(payload.documentFile
          ? {
              documentFileName: payload.documentFile.name,
              documentFileSize: `${(payload.documentFile.size / (1024 * 1024)).toFixed(1)} MB`,
            }
          : {}),
        status: 'draft',
        createdAt,
        updatedAt: createdAt,
        activeRevisionId: revisionId,
        activeRevisionNumber: 1,
        revisions: [revision],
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

  async createAndSubmitProposal(
    payload: CreateProposalPayload,
    onDraftCreated?: (
      proposal: Proposal,
      useDemoMode: boolean,
      documentUploaded: boolean,
    ) => void,
  ): Promise<{
    proposal: Proposal;
    revision: ProposalRevisionResource;
    useDemoMode: boolean;
  }> {
    const useDemoMode = isDemoModeEnabled();
    const proposal = await this.createProposal(payload, useDemoMode);
    const documentUploaded = !payload.documentFile;
    onDraftCreated?.({
      ...proposal,
      revisions: proposal.revisions?.map((revision) => ({ ...revision })),
    }, useDemoMode, documentUploaded);

    if (payload.documentFile) {
      await this.uploadProposalDocument(
        proposal.id,
        proposal.activeRevisionId,
        payload.documentFile,
        useDemoMode,
      );
      onDraftCreated?.({
        ...proposal,
        documentFileName: payload.documentFile.name,
        documentFileSize: `${(payload.documentFile.size / (1024 * 1024)).toFixed(1)} MB`,
        revisions: proposal.revisions?.map((revision) => ({ ...revision })),
      }, useDemoMode, true);
    }

    const revision = await this.submitProposal(
      proposal.id,
      proposal.activeRevisionId,
      useDemoMode,
    );

    return { proposal, revision, useDemoMode };
  },

  async uploadProposalDocument(
    proposalId: string | number,
    revisionId: string | number | undefined,
    file: File,
    useDemoMode = isDemoModeEnabled(),
  ): Promise<ProposalDocument | null> {
    if (useDemoMode) {
      return null;
    }
    if (!revisionId) {
      throw new Error('No se encontró la revisión vigente para asociar el documento.');
    }

    const formData = new FormData();
    formData.append('file', file);
    const response = await api.post<{ data: ProposalDocument }>(
      `/api/proposals/${String(proposalId)}/revisions/${String(revisionId)}/documents`,
      formData,
      { headers: { 'Content-Type': 'multipart/form-data' } },
    );

    const document = response.data.data;
    if (
      !document
      || document.proposal_id !== String(proposalId)
      || document.proposal_revision_id !== String(revisionId)
      || document.mime_type !== 'application/pdf'
    ) {
      throw new Error('El backend no confirmó la carga del documento PDF.');
    }
    return document;
  },

  async getProposalDocuments(
    proposalId: string | number,
    revisionId: string | number | undefined,
    useDemoMode = isDemoModeEnabled(),
  ): Promise<ProposalDocument[]> {
    if (useDemoMode) {
      return [];
    }
    if (!revisionId) {
      return [];
    }

    const response = await api.get<{ data: ProposalDocument[] }>(
      `/api/proposals/${String(proposalId)}/revisions/${String(revisionId)}/documents`,
    );
    return response.data.data;
  },

  async downloadProposalDocument(document: ProposalDocument): Promise<void> {
    const response = await api.get<Blob>(
      `/api/proposals/${document.proposal_id}/revisions/${document.proposal_revision_id}/documents/${document.id}/download`,
      { responseType: 'blob' },
    );
    const url = URL.createObjectURL(response.data);
    const link = window.document.createElement('a');
    link.href = url;
    link.download = document.file_name;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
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
      const found = demoProposalsFixture.find((p) => p.id === idStr);
      if (!found) {
        throw new Error('Propuesta no encontrada en modo demo.');
      }

      const createdAt = new Date().toISOString();
      const newRev: ProposalRevision = {
        id: `demo-rev-${Date.now()}`,
        proposal_id: idStr,
        parent_revision_id: found.activeRevisionId || null,
        revision_number: (found.revisions?.length || 0) + 1,
        title: found.title,
        description: found.description,
        category: found.category || null,
        metadata: data?.metadata || found.metadata || null,
        status: 'draft',
        submitted_at: null,
        created_at: createdAt,
        updated_at: createdAt,
      };
      found.revisions = [...(found.revisions || []), newRev];
      found.activeRevisionId = newRev.id;
      found.activeRevisionNumber = newRev.revision_number;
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
    useDemoMode = isDemoModeEnabled(),
  ): Promise<ProposalRevisionResource> {
    const idStr = String(proposalId);

    if (useDemoMode) {
      const index = demoProposalsFixture.findIndex((p) => p.id === idStr);
      if (index === -1) {
        throw new Error('Propuesta de demostración no encontrada.');
      }
      const proposal = demoProposalsFixture[index];
      if (proposal.status !== 'draft') {
        throw new Error('La propuesta de demostración ya fue enviada.');
      }

      const revision = proposal.revisions?.find(
        (item) => item.id === (revisionId ? String(revisionId) : proposal.activeRevisionId),
      );
      if (!revision) {
        throw new Error('La revisión vigente de demostración no está disponible.');
      }

      const submittedAt = new Date().toISOString();
      const submittedRevision: ProposalRevision = {
        ...revision,
        status: 'submitted',
        submitted_at: submittedAt,
        updated_at: submittedAt,
      };
      proposal.revisions = proposal.revisions?.map((item) =>
        item.id === submittedRevision.id ? submittedRevision : item,
      );
      proposal.status = 'submitted';
      proposal.updatedAt = submittedAt;
      return submittedRevision;
    }

    // Si cuenta con revisionId, utiliza la ruta formal de revisiones
    const targetUrl = revisionId
      ? `/api/proposals/${idStr}/revisions/${String(revisionId)}/submit`
      : `/api/proposals/${idStr}/submit`;

    const response = await api.post<{ data: ProposalRevisionResource }>(
      targetUrl,
    );

    const revision = response.data.data;
    if (
      !revision
      || revision.status !== 'submitted'
      || revision.proposal_id !== idStr
      || (revisionId && revision.id !== String(revisionId))
    ) {
      throw new Error('El backend no confirmó el envío de la revisión.');
    }
    return revision;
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

};
