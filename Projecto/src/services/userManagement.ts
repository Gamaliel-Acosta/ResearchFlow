import api from './api';

export type RoleCode =
  | 'researcher'
  | 'student'
  | 'evaluator'
  | 'coordinator'
  | 'admin';

export interface CreateUserData {
  name: string;
  email: string;
  password: string;
  roles: RoleCode[];
}

export interface ManagedUser {
  id: string;
  name: string;
  email: string;
  active: boolean;
  roles: RoleCode[];
}

interface UsersResponse {
  message: string;
  users: ManagedUser[];
}

interface UserStatusResponse {
  message: string;
  user: {
    id: string;
    name: string;
    email: string;
    active: boolean;
  };
}

interface ManagedUserResponse {
  message: string;
  user: ManagedUser;
}

export const userManagementService = {
  async getUsers(): Promise<ManagedUser[]> {
    const response = await api.get<UsersResponse>('/api/admin/users');

    return response.data.users;
  },

  async updateStatus(
    userId: string,
    active: boolean,
  ): Promise<UserStatusResponse> {
    const response = await api.patch<UserStatusResponse>(
      `/api/admin/users/${userId}/status`,
      { active },
    );

    return response.data;
  },

  async createUser(data: CreateUserData): Promise<ManagedUserResponse> {
    const response = await api.post<ManagedUserResponse>(
      '/api/admin/users',
      data,
    );

    return response.data;
  },

  async updateRoles(
    userId: string,
    roles: RoleCode[],
  ): Promise<ManagedUserResponse> {
    const response = await api.patch<ManagedUserResponse>(
      `/api/admin/users/${userId}/roles`,
      { roles },
    );

    return response.data;
  },
};
