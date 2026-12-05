import api from './api';
import type { ManagedUser } from './userManagement';

export interface Institution {
  id: string;
  name: string;
  code: string;
  is_active: boolean;
}

export interface CoordinatorInstitution {
  id: string;
  coordinator_id: string;
  institution_id: string;
  institution?: Institution;
  assigned_at: string;
  revoked_at?: string | null;
}

interface ResourceResponse<T> {
  data: T;
}

export const institutionManagementService = {
  async getInstitutions(): Promise<Institution[]> {
    const response = await api.get<ResourceResponse<Institution[]>>(
      '/api/admin/institutions',
    );
    return response.data.data;
  },

  async createInstitution(data: {
    name: string;
    code: string;
    is_active: boolean;
  }): Promise<Institution> {
    const response = await api.post<ResourceResponse<Institution>>(
      '/api/admin/institutions',
      data,
    );
    return response.data.data;
  },

  async updateInstitution(
    institutionId: string,
    data: Partial<Pick<Institution, 'name' | 'code' | 'is_active'>>,
  ): Promise<Institution> {
    const response = await api.patch<ResourceResponse<Institution>>(
      `/api/admin/institutions/${institutionId}`,
      data,
    );
    return response.data.data;
  },

  async assignCoordinator(
    institutionId: string,
    coordinatorId: string,
  ): Promise<CoordinatorInstitution> {
    const response = await api.post<ResourceResponse<CoordinatorInstitution>>(
      `/api/admin/institutions/${institutionId}/coordinators`,
      { coordinator_id: coordinatorId },
    );
    return response.data.data;
  },

  async getCoordinatorInstitutions(
    coordinatorId: string,
  ): Promise<CoordinatorInstitution[]> {
    const response = await api.get<ResourceResponse<CoordinatorInstitution[]>>(
      `/api/admin/coordinators/${coordinatorId}/institutions`,
    );
    return response.data.data;
  },

  async revokeCoordinator(
    institutionId: string,
    coordinatorId: string,
  ): Promise<void> {
    await api.delete(
      `/api/admin/institutions/${institutionId}/coordinators/${coordinatorId}`,
    );
  },
};

export function getActiveCoordinators(users: ManagedUser[]): ManagedUser[] {
  return users.filter((user) => user.active && user.roles.includes('coordinator'));
}
