import api from './api';
import type {
  ProjectMilestone,
  ProjectTask,
  ResearchProject,
  TaskStatus,
} from '../types/proposals';

// [MOCK CONTRACT: Almacén de proyectos, hitos y tareas para fallback e interactividad inmediata]
const mockProjectsStorage: ResearchProject[] = [
  {
    id: 'proj-001',
    code: 'PRJ-2026-01',
    title: 'Modelos de Razonamiento Estructurado para Auditoría Automatizada de Requisitos SPM',
    principalInvestigatorName: 'Dra. Elena Ramos Morales',
    startDate: '2026-01-15',
    endDate: '2027-01-15',
    status: 'active',
    budgetApproved: 185000,
    members: [
      { id: 'usr-1', name: 'Dra. Elena Ramos Morales', role: 'researcher', active: true },
      { id: 'usr-2', name: 'Carlos Méndez (Estudiante)', role: 'student', active: true },
      { id: 'usr-3', name: 'Lucía Fernández', role: 'researcher', active: true },
    ],
  },
  {
    id: 'proj-002',
    code: 'PRJ-2026-02',
    title: 'Plataforma Distribuida de Trazabilidad Académica con Criterios de Transparencia Abierta',
    principalInvestigatorName: 'Dr. Alejandro Torres',
    startDate: '2026-02-01',
    endDate: '2027-08-01',
    status: 'active',
    budgetApproved: 240000,
    members: [
      { id: 'usr-4', name: 'Dr. Alejandro Torres', role: 'researcher', active: true },
      { id: 'usr-5', name: 'Mariana Silva (Estudiante)', role: 'student', active: true },
    ],
  },
];

const mockMilestonesStorage: ProjectMilestone[] = [
  {
    id: 'ms-01',
    projectId: 'proj-001',
    title: 'Hito 1: Formalización del dataset de auditoría y métricas base',
    description: 'Levantamiento de los 17 defectos de referencia y establecimiento del ground truth.',
    targetDate: '2026-03-31',
    progressPercent: 100,
    status: 'completed',
    responsibleName: 'Dra. Elena Ramos Morales',
  },
  {
    id: 'ms-02',
    projectId: 'proj-001',
    title: 'Hito 2: Implementación de la estrategia de razonamiento estructurado (RAG)',
    description: 'Pipeline de análisis de requerimientos con prompts guiados y verificación estricta.',
    targetDate: '2026-07-31',
    progressPercent: 75,
    status: 'in_progress',
    responsibleName: 'Carlos Méndez (Estudiante)',
  },
  {
    id: 'ms-03',
    projectId: 'proj-001',
    title: 'Hito 3: Validación experimental comparativa y reducción de alucinaciones',
    description: 'Evaluación de precisión, recall y validación cruzada con evaluadores humanos.',
    targetDate: '2026-11-30',
    progressPercent: 30,
    status: 'in_progress',
    responsibleName: 'Lucía Fernández',
  },
];

const mockTasksStorage: ProjectTask[] = [
  {
    id: 'task-001',
    projectId: 'proj-001',
    milestoneId: 'ms-02',
    title: 'Extracción de requerimientos SPM en formato JSON estructurado',
    description: 'Parsear los documentos de especificación técnica y catalogar las cláusulas contractuales.',
    assignedToUser: {
      id: 'usr-2',
      name: 'Carlos Méndez (Estudiante)',
      email: 'carlos.mendez@universidad.edu.mx',
      role: 'student',
    },
    priority: 'high',
    status: 'in_progress',
    dueDate: '2026-12-01',
    deliverableEvidence: {
      id: 'ev-01',
      fileName: 'Extractor_JSON_v1.zip',
      fileSize: '4.8 MB',
      submittedAt: '2026-11-20T14:00:00Z',
      submittedBy: 'Carlos Méndez (Estudiante)',
      description: 'Script en Python y dataset preliminar de 50 especificaciones procesadas.',
      validationStatus: 'approved',
      feedback: 'Validado satisfactoriamente por la investigadora principal.',
    },
  },
  {
    id: 'task-002',
    projectId: 'proj-001',
    milestoneId: 'ms-02',
    title: 'Diseño de la matriz de verificación para detección de ambigüedad en requisitos',
    description: 'Construir rúbrica heurística para clasificar cláusulas de aceptación incompletas.',
    assignedToUser: {
      id: 'usr-2',
      name: 'Carlos Méndez (Estudiante)',
      email: 'carlos.mendez@universidad.edu.mx',
      role: 'student',
    },
    priority: 'medium',
    status: 'in_review',
    dueDate: '2026-12-10',
    deliverableEvidence: {
      id: 'ev-02',
      fileName: 'Matriz_Heuristica_SPM.pdf',
      fileSize: '1.2 MB',
      submittedAt: '2026-11-22T19:30:00Z',
      submittedBy: 'Carlos Méndez (Estudiante)',
      description: 'Documento técnico con 12 reglas de inferencia para detección de ambigüedades.',
      validationStatus: 'pending',
    },
  },
  {
    id: 'task-003',
    projectId: 'proj-001',
    milestoneId: 'ms-03',
    title: 'Reporte de pruebas con modelo Few-shot vs Razonamiento Estructurado',
    description: 'Medición de métricas de precisión y recall sobre los 17 defectos de auditoría.',
    assignedToUser: {
      id: 'usr-1',
      name: 'Dra. Elena Ramos Morales',
      email: 'elena.ramos@investigacion.edu.mx',
      role: 'researcher',
    },
    priority: 'high',
    status: 'todo',
    dueDate: '2026-12-20',
  },
];

export const projectService = {
  /**
   * Obtiene los proyectos autorizados para el usuario.
   */
  async getProjects(): Promise<ResearchProject[]> {
    try {
      const response = await api.get<{ message?: string; projects: ResearchProject[] }>(
        '/api/projects',
      );
      return response.data.projects;
    } catch {
      return [...mockProjectsStorage];
    }
  },

  /**
   * Obtiene los hitos asociados a un proyecto.
   */
  async getMilestones(projectId: string): Promise<ProjectMilestone[]> {
    try {
      const response = await api.get<{ message?: string; milestones: ProjectMilestone[] }>(
        `/api/projects/${projectId}/milestones`,
      );
      return response.data.milestones;
    } catch {
      return mockMilestonesStorage.filter((m) => m.projectId === projectId);
    }
  },

  /**
   * Obtiene las tareas de un proyecto (o tareas asignadas a un estudiante).
   */
  async getTasks(projectId?: string, userEmail?: string): Promise<ProjectTask[]> {
    try {
      const response = await api.get<{ message?: string; tasks: ProjectTask[] }>(
        '/api/tasks',
        { params: { projectId, userEmail } },
      );
      return response.data.tasks;
    } catch {
      let filtered = [...mockTasksStorage];
      if (projectId) {
        filtered = filtered.filter((t) => t.projectId === projectId);
      }
      if (userEmail) {
        filtered = filtered.filter((t) =>
          t.assignedToUser.email.toLowerCase() === userEmail.toLowerCase(),
        );
      }
      return filtered;
    }
  },

  /**
   * Actualiza el estado de una tarea asignada (por ejemplo, para que el estudiante marque 'in_progress' o 'in_review').
   */
  async updateTaskStatus(taskId: string, status: TaskStatus): Promise<ProjectTask> {
    try {
      const response = await api.patch<{ message?: string; task: ProjectTask }>(
        `/api/tasks/${taskId}/status`,
        { status },
      );
      return response.data.task;
    } catch {
      const index = mockTasksStorage.findIndex((t) => t.id === taskId);
      if (index === -1) {
        throw new Error('Tarea no encontrada');
      }
      mockTasksStorage[index].status = status;
      return { ...mockTasksStorage[index] };
    }
  },

  /**
   * Carga una evidencia documental vinculada a una tarea.
   */
  async uploadDeliverableEvidence(
    taskId: string,
    data: {
      file: File;
      description: string;
      submittedByName: string;
    },
  ): Promise<ProjectTask> {
    try {
      const formData = new FormData();
      formData.append('file', data.file);
      formData.append('description', data.description);

      const response = await api.post<{ message?: string; task: ProjectTask }>(
        `/api/tasks/${taskId}/evidence`,
        formData,
        { headers: { 'Content-Type': 'multipart/form-data' } },
      );
      return response.data.task;
    } catch {
      const index = mockTasksStorage.findIndex((t) => t.id === taskId);
      if (index === -1) {
        throw new Error('Tarea no encontrada');
      }
      mockTasksStorage[index].deliverableEvidence = {
        id: `ev-${Date.now()}`,
        fileName: data.file.name,
        fileSize: `${(data.file.size / (1024 * 1024)).toFixed(2)} MB`,
        submittedAt: new Date().toISOString(),
        submittedBy: data.submittedByName,
        description: data.description,
        validationStatus: 'pending',
      };
      mockTasksStorage[index].status = 'in_review';
      return { ...mockTasksStorage[index] };
    }
  },

  /**
   * Valida (aprueba o solicita ajustes) sobre una evidencia de entregable.
   */
  async validateDeliverable(
    taskId: string,
    approved: boolean,
    feedback: string,
  ): Promise<ProjectTask> {
    try {
      const response = await api.post<{ message?: string; task: ProjectTask }>(
        `/api/tasks/${taskId}/validate-evidence`,
        { approved, feedback },
      );
      return response.data.task;
    } catch {
      const index = mockTasksStorage.findIndex((t) => t.id === taskId);
      if (index === -1 || !mockTasksStorage[index].deliverableEvidence) {
        throw new Error('Evidencia o tarea no encontrada');
      }
      mockTasksStorage[index].deliverableEvidence!.validationStatus = approved
        ? 'approved'
        : 'rejected';
      mockTasksStorage[index].deliverableEvidence!.feedback = feedback;
      if (approved) {
        mockTasksStorage[index].status = 'completed';
      }
      return { ...mockTasksStorage[index] };
    }
  },
};
