import api from './api';
import type {
  EvidenceClassification,
  ProjectEvidence,
  ProjectMembership,
  ProjectMilestone,
  ProjectStatus,
  ProjectTask,
  ProjectTaskEvent,
  ProjectTaskPriority,
  ProjectTaskStatus,
  ResearchProject,
} from '../types/projects';

interface ApiCollection<T> {
  data: T[];
}

interface ApiItem<T> {
  data: T;
}

export const projectService = {
  async getProjects(): Promise<ResearchProject[]> {
    const response = await api.get<ApiCollection<ResearchProject>>('/api/projects');
    return response.data.data;
  },

  async getProject(projectId: string): Promise<ResearchProject> {
    const response = await api.get<ApiItem<ResearchProject>>(`/api/projects/${projectId}`);
    return response.data.data;
  },

  async updateProject(
    projectId: string,
    data: { title?: string; description?: string | null; status?: ProjectStatus },
  ): Promise<ResearchProject> {
    const response = await api.patch<ApiItem<ResearchProject>>(`/api/projects/${projectId}`, data);
    return response.data.data;
  },

  async getMembers(projectId: string): Promise<ProjectMembership[]> {
    const response = await api.get<ApiCollection<ProjectMembership>>(
      `/api/projects/${projectId}/members`,
    );
    return response.data.data;
  },

  async getMembershipHistory(projectId: string): Promise<ProjectMembership[]> {
    const response = await api.get<ApiCollection<ProjectMembership>>(
      `/api/projects/${projectId}/memberships/history`,
    );
    return response.data.data;
  },

  async addMember(projectId: string, userId: string): Promise<ProjectMembership> {
    const response = await api.post<ApiItem<ProjectMembership>>(
      `/api/projects/${projectId}/members`,
      { user_id: userId },
    );
    return response.data.data;
  },

  async deactivateMember(projectId: string, membershipId: string): Promise<ProjectMembership> {
    const response = await api.delete<ApiItem<ProjectMembership>>(
      `/api/projects/${projectId}/members/${membershipId}`,
    );
    return response.data.data;
  },

  async reactivateMember(projectId: string, membershipId: string): Promise<ProjectMembership> {
    const response = await api.post<ApiItem<ProjectMembership>>(
      `/api/projects/${projectId}/members/${membershipId}/reactivate`,
    );
    return response.data.data;
  },

  async getMilestones(projectId: string): Promise<ProjectMilestone[]> {
    const response = await api.get<ApiCollection<ProjectMilestone>>(
      `/api/projects/${projectId}/milestones`,
    );
    return response.data.data;
  },

  async createMilestone(
    projectId: string,
    data: { title: string; description?: string; target_date?: string },
  ): Promise<ProjectMilestone> {
    const response = await api.post<ApiItem<ProjectMilestone>>(
      `/api/projects/${projectId}/milestones`,
      data,
    );
    return response.data.data;
  },

  async updateMilestone(
    projectId: string,
    milestoneId: string,
    data: { title?: string; description?: string | null; target_date?: string | null },
  ): Promise<ProjectMilestone> {
    const response = await api.patch<ApiItem<ProjectMilestone>>(
      `/api/projects/${projectId}/milestones/${milestoneId}`,
      data,
    );
    return response.data.data;
  },

  async getTasks(projectId: string): Promise<ProjectTask[]> {
    const response = await api.get<ApiCollection<ProjectTask>>(
      `/api/projects/${projectId}/tasks`,
    );
    return response.data.data;
  },

  async createTask(
    projectId: string,
    data: {
      milestone_id?: string | null;
      assigned_to: string;
      title: string;
      description?: string;
      priority: ProjectTaskPriority;
      due_date?: string;
    },
  ): Promise<ProjectTask> {
    const response = await api.post<ApiItem<ProjectTask>>(
      `/api/projects/${projectId}/tasks`,
      data,
    );
    return response.data.data;
  },

  async updateTask(
    projectId: string,
    taskId: string,
    data: {
      milestone_id?: string | null;
      assigned_to?: string;
      title?: string;
      description?: string | null;
      priority?: ProjectTaskPriority;
      due_date?: string | null;
    },
  ): Promise<ProjectTask> {
    const response = await api.patch<ApiItem<ProjectTask>>(
      `/api/projects/${projectId}/tasks/${taskId}`,
      data,
    );
    return response.data.data;
  },

  async updateTaskStatus(
    projectId: string,
    taskId: string,
    status: ProjectTaskStatus,
  ): Promise<ProjectTask> {
    const response = await api.patch<ApiItem<ProjectTask>>(
      `/api/projects/${projectId}/tasks/${taskId}/status`,
      { status },
    );
    return response.data.data;
  },

  async getTaskHistory(projectId: string, taskId: string): Promise<ProjectTaskEvent[]> {
    const response = await api.get<ApiCollection<ProjectTaskEvent>>(
      `/api/projects/${projectId}/tasks/${taskId}/history`,
    );
    return response.data.data;
  },

  async getEvidences(projectId: string): Promise<ProjectEvidence[]> {
    const response = await api.get<ApiCollection<ProjectEvidence>>(
      `/api/projects/${projectId}/evidences`,
    );
    return response.data.data;
  },

  async uploadEvidence(
    projectId: string,
    taskId: string,
    data: { file: File; description: string; classification: EvidenceClassification },
  ): Promise<ProjectEvidence> {
    const form = new FormData();
    form.append('file', data.file);
    form.append('description', data.description);
    form.append('classification', data.classification);
    const response = await api.post<ApiItem<ProjectEvidence>>(
      `/api/projects/${projectId}/tasks/${taskId}/evidences`,
      form,
      { headers: { 'Content-Type': 'multipart/form-data' } },
    );
    return response.data.data;
  },

  async downloadEvidence(evidence: ProjectEvidence): Promise<void> {
    const response = await api.get<Blob>(`/api/evidences/${evidence.id}/download`, {
      responseType: 'blob',
    });
    const url = URL.createObjectURL(response.data);
    const link = document.createElement('a');
    link.href = url;
    link.download = evidence.file_name;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
};
