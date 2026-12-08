export interface DashboardMetric {
  key: string;
  label: string;
  value: number;
}

export interface DashboardChart {
  key: string;
  title: string;
  items: Array<{ label: string; value: number }>;
}

export interface DashboardProposal {
  id: string;
  title: string;
  status: string;
  revision_status: string | null;
  revision_number: number | null;
  updated_at: string | null;
}

export interface DashboardAssignment {
  id: string;
  proposal_title: string | null;
  revision_number: number | null;
  evaluator_name: string | null;
  assigned_at: string | null;
  status: 'pending' | 'submitted';
  verdict: string | null;
}

export interface DashboardProject {
  id: string;
  title: string;
  status: string;
  activated_at: string | null;
  tasks_count: number;
  completed_tasks_count: number;
}

export interface DashboardTask {
  id: string;
  title: string;
  project_title: string | null;
  status: string;
  due_date: string | null;
}

export interface DashboardMilestone {
  id: string;
  title: string;
  project_title: string;
  target_date: string | null;
}

export interface DashboardEvidence {
  id: string;
  file_name: string;
  classification: string;
  task_title: string | null;
  project_title: string | null;
  uploader_name: string | null;
  uploaded_at: string | null;
}

export interface DashboardActivity {
  id: string;
  action: string;
  task_title: string | null;
  project_title: string | null;
  actor_name: string | null;
  created_at: string | null;
}

export interface DashboardUser {
  id: string;
  name: string;
  email: string;
  active: boolean;
  created_at: string | null;
}

export interface DashboardInstitution {
  id: string;
  name: string;
  code: string;
  is_active: boolean;
  created_at: string | null;
}

export interface DashboardData {
  roles: string[];
  metrics: DashboardMetric[];
  charts: DashboardChart[];
  proposals: DashboardProposal[];
  assignments: DashboardAssignment[];
  projects: DashboardProject[];
  tasks: DashboardTask[];
  milestones: DashboardMilestone[];
  evidences: DashboardEvidence[];
  activity: DashboardActivity[];
  users: DashboardUser[];
  institutions: DashboardInstitution[];
}
