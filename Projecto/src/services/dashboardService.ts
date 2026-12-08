import api from './api';
import type { DashboardData } from '../types/dashboard';

interface DashboardResponse {
  data: DashboardData;
}

export const dashboardService = {
  async getDashboard(signal?: AbortSignal): Promise<DashboardData> {
    const response = await api.get<DashboardResponse>('/api/dashboard', { signal });
    return response.data.data;
  },
};
