import api from './api';
import { isDemoModeEnabled } from '../config/demoMode';
import type {
  ProjectMilestone,
  ProjectTask,
  ResearchProject,
  TaskStatus,
} from '../types/proposals';

// Almacén de proyectos de demostración exclusivamente para desarrollo explícito (Demo Mode)
const demoProjectsFixture: ResearchProject[] = [
  {
    id: 'demo-proj-001',
    code: 'DEMO-PRJ-01',
    title: '[DEMO] Auditoría Automatizada de Requisitos SPM',
    principalInvestigatorName: 'Dra. Elena Ramos Morales',
    startDate: '2026-01-15',
    endDate: '2027-01-15',
    status: 'active',
    budgetApproved: 185000,
    members: [
      { id: 'usr-1', name: 'Dra. Elena Ramos Morales', email: 'elena.ramos@investigacion.edu.mx', role: 'researcher', active: true },
      { id: 'usr-2', name: 'Carlos Méndez (Estudiante Activo)', email: 'carlos.mendez@universidad.edu.mx', role: 'student', active: true },
      { id: 'usr-3', name: 'Estudiante Inactivo (BR-02)', email: 'estudiante.inactivo@universidad.edu.mx', role: 'student', active: false },
    ],
  },
];

const demoMilestonesFixture: ProjectMilestone[] = [
  {
    id: 'demo-ms-01',
    projectId: 'demo-proj-001',
    title: 'Hito 1: Formalización de dataset de auditoría SPM',
    description: 'Levantamiento de los 17 defectos de referencia.',
    targetDate: '2026-03-31',
    progressPercent: 100,
    status: 'completed',
    responsibleName: 'Dra. Elena Ramos Morales',
  },
  {
    id: 'demo-ms-02',
    projectId: 'demo-proj-001',
    title: 'Hito 2: Implementación de RAG y Trazabilidad',
    description: 'Pipeline de análisis con verificación documental estricta.',
    targetDate: '2026-07-31',
    progressPercent: 70,
    status: 'in_progress',
    responsibleName: 'Carlos Méndez',
  },
];

const demoTasksFixture: ProjectTask[] = [
  {
    id: 'demo-task-001',
    projectId: 'demo-proj-001',
    milestoneId: 'demo-ms-02',
    title: 'Extracción de requerimientos SPM en JSON estructurado',
    description: 'Catalogar cláusulas contractuales.',
    assignedToUser: {
      id: 'usr-2',
      name: 'Carlos Méndez (Estudiante)',
      email: 'carlos.mendez@universidad.edu.mx',
      role: 'student',
    },
    priority: 'high',
    status: 'in_progress',
    dueDate: '2026-12-01',
    isConfidential: true,
    deliverableEvidence: {
      id: 'demo-ev-01',
      fileName: 'Extractor_JSON_v1.zip',
      fileSize: '4.8 MB',
      submittedAt: '2026-11-20T14:00:00Z',
      submittedBy: 'Carlos Méndez (Estudiante)',
      description: 'Script y dataset de pruebas procesadas.',
      isConfidential: true,
      validationStatus: 'approved',
      feedback: 'Validado por la investigadora principal.',
    },
  },
  {
    id: 'demo-task-002',
    projectId: 'demo-proj-001',
    milestoneId: 'demo-ms-02',
    title: 'Matriz de verificación técnica para requisitos confidenciales',
    description: 'Especificación interna del proyecto sujeta a confidencialidad institucional.',
    assignedToUser: {
      id: 'usr-2',
      name: 'Carlos Méndez (Estudiante)',
      email: 'carlos.mendez@universidad.edu.mx',
      role: 'student',
    },
    priority: 'medium',
    status: 'in_review',
    dueDate: '2026-12-10',
    isConfidential: true,
    deliverableEvidence: {
      id: 'demo-ev-02',
      fileName: 'Matriz_Confidencial_SPM.pdf',
      fileSize: '1.2 MB',
      submittedAt: '2026-11-22T19:30:00Z',
      submittedBy: 'Carlos Méndez (Estudiante)',
      description: 'Matriz técnica de seguridad y acceso confidencial.',
      isConfidential: true,
      validationStatus: 'pending',
    },
  },
];

export const projectService = {
  /**
   * Obtiene los proyectos autorizados para el usuario.
   * En modo oficial, consulta el backend y propaga cualquier error HTTP.
   */
  async getProjects(): Promise<ResearchProject[]> {
    if (isDemoModeEnabled()) {
      return [...demoProjectsFixture];
    }

    const response = await api.get<{ message?: string; projects: ResearchProject[] }>(
      '/api/projects',
    );
    return response.data.projects;
  },

  /**
   * Obtiene los hitos asociados a un proyecto.
   */
  async getMilestones(projectId: string): Promise<ProjectMilestone[]> {
    if (isDemoModeEnabled()) {
      return demoMilestonesFixture.filter((m) => m.projectId === projectId);
    }

    const response = await api.get<{ message?: string; milestones: ProjectMilestone[] }>(
      `/api/projects/${projectId}/milestones`,
    );
    return response.data.milestones;
  },

  /**
   * Obtiene las tareas de un proyecto.
   */
  async getTasks(projectId?: string, userEmail?: string): Promise<ProjectTask[]> {
    if (isDemoModeEnabled()) {
      let filtered = [...demoTasksFixture];
      if (projectId) {
        filtered = filtered.filter((t) => t.projectId === projectId);
      }
      if (userEmail) {
        filtered = filtered.filter(
          (t) => t.assignedToUser.email.toLowerCase() === userEmail.toLowerCase(),
        );
      }
      return filtered;
    }

    const response = await api.get<{ message?: string; tasks: ProjectTask[] }>(
      '/api/tasks',
      { params: { projectId, userEmail } },
    );
    return response.data.tasks;
  },

  /**
   * Actualiza el estado de una tarea asignada.
   * Requiere confirmación del servidor.
   */
  async updateTaskStatus(taskId: string, status: TaskStatus): Promise<ProjectTask> {
    if (isDemoModeEnabled()) {
      const index = demoTasksFixture.findIndex((t) => t.id === taskId);
      if (index === -1) throw new Error('Tarea de demostración no encontrada');
      demoTasksFixture[index].status = status;
      return { ...demoTasksFixture[index] };
    }

    const response = await api.patch<{ message?: string; task: ProjectTask }>(
      `/api/tasks/${taskId}/status`,
      { status },
    );
    return response.data.task;
  },

  /**
   * Carga una evidencia documental vinculada a una tarea.
   * Requiere confirmación real de almacenamiento en el backend.
   */
  async uploadDeliverableEvidence(
    taskId: string,
    data: {
      file: File;
      description: string;
      submittedByName: string;
      isConfidential?: boolean;
    },
  ): Promise<ProjectTask> {
    if (isDemoModeEnabled()) {
      const index = demoTasksFixture.findIndex((t) => t.id === taskId);
      if (index === -1) throw new Error('Tarea de demostración no encontrada');
      demoTasksFixture[index].deliverableEvidence = {
        id: `demo-ev-${Date.now()}`,
        fileName: data.file.name,
        fileSize: `${(data.file.size / (1024 * 1024)).toFixed(2)} MB`,
        submittedAt: new Date().toISOString(),
        submittedBy: data.submittedByName,
        description: data.description,
        isConfidential: Boolean(data.isConfidential),
        validationStatus: 'pending',
      };
      demoTasksFixture[index].status = 'in_review';
      return { ...demoTasksFixture[index] };
    }

    const formData = new FormData();
    formData.append('file', data.file);
    formData.append('description', data.description);
    if (data.isConfidential) {
      formData.append('is_confidential', 'true');
    }

    const response = await api.post<{ message?: string; task: ProjectTask }>(
      `/api/tasks/${taskId}/evidence`,
      formData,
      { headers: { 'Content-Type': 'multipart/form-data' } },
    );
    return response.data.task;
  },

  /**
   * Valida (aprueba o requiere ajustes) sobre una evidencia de entregable.
   * Requiere confirmación real del backend.
   */
  async validateDeliverable(
    taskId: string,
    approved: boolean,
    feedback: string,
  ): Promise<ProjectTask> {
    if (isDemoModeEnabled()) {
      const index = demoTasksFixture.findIndex((t) => t.id === taskId);
      if (index === -1 || !demoTasksFixture[index].deliverableEvidence) {
        throw new Error('Evidencia de demostración no encontrada');
      }
      demoTasksFixture[index].deliverableEvidence!.validationStatus = approved
        ? 'approved'
        : 'rejected';
      demoTasksFixture[index].deliverableEvidence!.feedback = feedback;
      if (approved) {
        demoTasksFixture[index].status = 'completed';
      }
      return { ...demoTasksFixture[index] };
    }

    const response = await api.post<{ message?: string; task: ProjectTask }>(
      `/api/tasks/${taskId}/validate-evidence`,
      { approved, feedback },
    );
    return response.data.task;
  },
};
