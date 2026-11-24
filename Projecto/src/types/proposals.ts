import type { RoleCode } from './auth';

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

export interface Proposal {
  id: string;
  code: string;
  title: string;
  researchArea: string;
  abstract: string;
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
  status: ProposalStatus;
  createdAt: string;
  updatedAt: string;
  activeRevisionId?: string;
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
 * BR-01: La activación requiere dos evaluaciones favorables de evaluadores distintos
 * sobre la misma revisión vigente y una decisión favorable del coordinador.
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
      `BR-01: Requiere al menos dos evaluaciones favorables de evaluadores distintos sobre la revisión vigente (registradas: ${distinctEvaluators.size}).`,
    );
  }

  if (
    !proposal.coordinatorDecision ||
    proposal.coordinatorDecision.verdict !== 'approved'
  ) {
    reasons.push(
      'BR-01: Requiere una resolución institucional favorable emitida por el Coordinador.',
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
 * BR-02: El acceso de estudiantes a evidencias confidenciales requiere membresía activa
 * y debe desaparecer cuando esta se desactiva.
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
