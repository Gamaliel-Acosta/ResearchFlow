export type ProjectStatus = 'active' | 'suspended' | 'completed';
export type MembershipStatus = 'active' | 'revoked';
export type EvidenceClassification = 'public' | 'internal' | 'confidential';
export type ProjectTaskStatus = 'todo' | 'in_progress' | 'in_review' | 'completed';
export type ProjectTaskPriority = 'low' | 'medium' | 'high';

export interface ResearchProject {
  id: string;
  code: string;
  proposal_id: string;
  source_revision_id: string;
  institution_id: string;
  title: string;
  description: string | null;
  status: ProjectStatus;
  activated_by: string;
  activated_at: string;
  principal_investigator: {
    id: string;
    name: string;
    email: string;
  };
  source_revision: {
    id: string;
    revision_number: number;
    submitted_at: string | null;
  };
  institution: {
    id: string;
    name: string;
    code: string;
  };
  permissions: {
    manage: boolean;
  };
}

export interface ProjectMembership {
  id: string;
  project_id: string;
  user_id: string;
  name: string | null;
  email: string | null;
  roles: string[];
  status: MembershipStatus;
  added_by: string;
  added_by_name: string | null;
  joined_at: string;
  revoked_by: string | null;
  revoked_by_name: string | null;
  revoked_at: string | null;
}

export interface ProjectMilestone {
  id: string;
  project_id: string;
  title: string;
  description: string | null;
  target_date: string | null;
  status: 'pending' | 'in_progress' | 'completed' | 'overdue';
  progress_percent: number;
  task_count: number;
  completed_task_count: number;
  created_by: string;
}

export interface ProjectEvidence {
  id: string;
  project_id: string;
  task_id: string;
  uploaded_by: string;
  uploader_name: string | null;
  classification: EvidenceClassification;
  file_name: string;
  mime_type: string;
  size: number;
  sha256: string;
  description: string | null;
  uploaded_at: string;
}

export interface ProjectTask {
  id: string;
  project_id: string;
  milestone_id: string | null;
  title: string;
  description: string | null;
  assigned_to: string;
  assignee: {
    id: string;
    name: string;
    email: string;
  };
  priority: ProjectTaskPriority;
  status: ProjectTaskStatus;
  due_date: string | null;
  evidences: ProjectEvidence[];
  created_at: string;
  updated_at: string;
}

export interface ProjectTaskEvent {
  id: string;
  task_id: string;
  actor_id: string;
  actor_name: string | null;
  action: string;
  changes: Record<string, { from?: unknown; to?: unknown }> | null;
  created_at: string;
}

export interface ProjectActivationReadiness {
  ready: boolean;
  revision_id: string | null;
  favorable_evaluation_count: number;
  coordinator_decision: {
    decision: string;
    decision_number: number;
    decided_at: string;
  } | null;
  already_activated: boolean;
}
