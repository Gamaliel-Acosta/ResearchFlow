import type { RoleCode } from './auth';

export type ProposalStatus =
  | 'draft'
  | 'submitted'
  | 'in_review'
  | 'changes_requested'
  | 'approved'
  | 'rejected';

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

export interface ProposalEvaluationRubric {
  methodologyScore: number; // 0 - 25
  feasibilityScore: number; // 0 - 25
  relevanceScore: number;   // 0 - 25
  budgetScore: number;      // 0 - 25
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
  deliverableEvidence?: {
    id: string;
    fileName: string;
    fileSize: string;
    submittedAt: string;
    submittedBy: string;
    description: string;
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
    role: RoleCode;
    active: boolean;
  }[];
}
