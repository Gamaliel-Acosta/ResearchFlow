import type { RoleCode } from './auth';
export * from './evaluations';

export type ProposalStatus =
  | 'draft'
  | 'submitted'
  | 'in_review'
  | 'changes_requested'
  | 'approved'
  | 'rejected'
  | 'active';

export interface EvaluationRecord {
  evaluatorId: string;
  evaluatorName: string;
  verdict: 'approved' | 'changes_requested' | 'rejected';
  submittedAt: string;
  comments?: string;
}

/**
 * Contratos directos alineados con backend/docs/api/proposals-contract.md
 */

// Sección 3: Crear propuesta (POST /api/proposals)
export interface ProposalCreatePayload {
  title: string;
  description: string;
  category?: string;
  metadata?: Record<string, unknown>;
}

// Sección 4: Editar borrador (PATCH /api/proposals/{proposal})
export interface ProposalUpdatePayload {
  title?: string;
  description?: string;
  category?: string;
  metadata?: Record<string, unknown>;
}

// Resource response for proposal revisions from Laravel.
export interface ProposalRevisionResource {
  id: string;
  proposal_id: string;
  parent_revision_id: string | null;
  revision_number: number;
  title: string;
  description: string | null;
  category: string | null;
  metadata: Record<string, unknown> | null;
  status: 'draft' | 'submitted';
  submitted_at: string | null;
  created_at: string;
  updated_at: string;
}

export type ProposalRevision = ProposalRevisionResource;

export interface ProposalDocument {
  id: string;
  proposal_id: string;
  proposal_revision_id: string;
  uploaded_by: string;
  file_name: string;
  mime_type: 'application/pdf';
  size: number;
  sha256: string;
  created_at: string;
}

// Sección 7: Consultar estado (GET /api/proposals/{proposal}/status)
export interface ProposalStatusResponse {
  proposal_status: ProposalStatus;
  revision_status?: string;
  revision_id?: string;
  submitted_at?: string | null;
}

// Respuesta de recurso único del backend
export interface ProposalBackendResponse {
  id: string;
  researcher_id?: string;
  title: string;
  description: string;
  category?: string;
  metadata?: Record<string, unknown>;
  status: ProposalStatus;
  current_revision_id?: string | null;
  current_revision?: {
    id: string;
    revision_number: number;
    status: string;
    submitted_at?: string | null;
  } | null;
  institution_id?: string | null;
  created_at?: string;
  updated_at?: string;
  owner?: {
    id: string;
    name: string;
    email: string;
  };
  revisions?: ProposalRevision[];
}

// Respuesta de lista (GET /api/proposals) según contrato: { "data": [], "meta": {} }
export interface ProposalListResponse {
  data: ProposalBackendResponse[];
  meta?: Record<string, unknown>;
}

/**
 * Modelo de propuesta enriquecido para interfaces de usuario
 */
export interface Proposal {
  id: string;
  code: string;
  title: string;
  description: string; // Campo canónico del contrato
  abstract?: string;   // Alias compatible con descripción
  category?: string;   // Campo canónico del contrato
  researchArea: string;// Alias de categoría
  metadata?: Record<string, unknown>;
  principalInvestigator: {
    id: string;
    name: string;
    email: string;
  };
  collaborators: string[];
  budget: number;
  durationMonths: number;
  documentFileName?: string;
  documentFileSize?: string;
  documents?: ProposalDocument[];
  status: ProposalStatus;
  createdAt: string;
  updatedAt: string;
  activeRevisionId?: string;
  activeRevisionNumber?: number;
  revisions?: ProposalRevision[];
  evaluations?: EvaluationRecord[];
  coordinatorDecision?: {
    coordinatorName: string;
    verdict: 'approved' | 'changes_requested' | 'rejected';
    decidedAt: string;
    observations: string;
  };
  assignedEvaluators?: {
    id: string;
    name: string;
    status: 'pending' | 'completed';
    score?: number;
  }[];
  feedbackNotes?: {
    author: string;
    role: string;
    date: string;
    comment: string;
    decision?: string;
  }[];
}

/**
 * BR-01: La activación de un proyecto requiere al menos dos evaluaciones favorables
 * de evaluadores distintos, asignados a la misma revisión vigente, además de una
 * decisión favorable del coordinador.
 */
export function validateBR01Activation(proposal: Proposal): {
  isEligible: boolean;
  reasons: string[];
} {
  const reasons: string[] = [];
  const evaluations = proposal.evaluations || [];
  const favorableEvaluations = evaluations.filter((e) => e.verdict === 'approved');
  const distinctEvaluators = new Set(favorableEvaluations.map((e) => e.evaluatorId));

  if (distinctEvaluators.size < 2) {
    reasons.push(
      `BR-01: Requiere al menos dos evaluaciones favorables de evaluadores distintos asignados a la misma revisión vigente (actualmente: ${distinctEvaluators.size} registradas).`,
    );
  }

  if (
    !proposal.coordinatorDecision ||
    proposal.coordinatorDecision.verdict !== 'approved'
  ) {
    reasons.push(
      'BR-01: Requiere una decisión institucional favorable emitida por el Coordinador.',
    );
  }

  return {
    isEligible: reasons.length === 0,
    reasons,
  };
}

export interface ProposalEvaluationRubric {
  methodologyScore?: number;
  feasibilityScore?: number;
  relevanceScore?: number;
  budgetScore?: number;
  methodologyComments: string;
  feasibilityComments: string;
  relevanceComments: string;
  budgetComments: string;
  generalObservations: string;
  verdict: 'approved' | 'changes_requested' | 'rejected';
}

export interface AssignedReview {
  reviewId: string;
  proposalId: string;
  proposalCode: string;
  proposalTitle: string;
  researchArea: string;
  abstract: string;
  principalInvestigatorName: string;
  submissionDate: string;
  deadlineDate: string;
  documentUrl?: string;
  status: 'pending' | 'completed';
  evaluatorId?: string;
  evaluation?: ProposalEvaluationRubric;
  submittedAt?: string;
}

export type TaskStatus = 'todo' | 'in_progress' | 'in_review' | 'completed';
export type TaskPriority = 'low' | 'medium' | 'high';

export interface ProjectTask {
  id: string;
  projectId: string;
  milestoneId: string;
  title: string;
  description: string;
  assignedToUser: {
    id: string;
    name: string;
    email: string;
    role: RoleCode;
  };
  priority: TaskPriority;
  status: TaskStatus;
  dueDate: string;
  isConfidential?: boolean;
  deliverableEvidence?: {
    id: string;
    fileName: string;
    fileSize: string;
    submittedAt: string;
    submittedBy: string;
    description: string;
    isConfidential?: boolean;
    validationStatus: 'pending' | 'approved' | 'rejected';
    feedback?: string;
  };
}

export interface ProjectMilestone {
  id: string;
  projectId: string;
  title: string;
  description: string;
  targetDate: string;
  progressPercent: number;
  status: 'pending' | 'in_progress' | 'completed' | 'overdue';
  responsibleName: string;
}

export interface ResearchProject {
  id: string;
  code: string;
  title: string;
  principalInvestigatorName: string;
  startDate: string;
  endDate: string;
  status: 'active' | 'completed' | 'suspended';
  budgetApproved: number;
  members: {
    id: string;
    name: string;
    email: string;
    role: RoleCode;
    active: boolean; // Requerido por BR-02
  }[];
}

/**
 * BR-02: Los estudiantes solamente pueden acceder a evidencias confidenciales
 * cuando tienen una membresía activa en el proyecto.
 */
export function checkStudentConfidentialAccess(
  project: ResearchProject,
  studentEmail?: string,
): { hasAccess: boolean; reason?: string } {
  if (!studentEmail) {
    return { hasAccess: false, reason: 'BR-02: No se pudo identificar la cuenta del estudiante.' };
  }

  const member = project.members.find(
    (m) => m.email.toLowerCase() === studentEmail.toLowerCase(),
  );

  if (!member) {
    return {
      hasAccess: false,
      reason: 'BR-02: El estudiante no está adscrito como miembro del proyecto.',
    };
  }

  if (!member.active) {
    return {
      hasAccess: false,
      reason: 'BR-02: La membresía del estudiante se encuentra inactiva. El acceso a evidencias confidenciales está restringido.',
    };
  }

  return { hasAccess: true };
}
