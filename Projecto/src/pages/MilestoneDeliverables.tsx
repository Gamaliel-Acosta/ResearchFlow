import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { useAuth } from '../context/useAuth';
import { projectService } from '../services/projectService';
import type {
  EvidenceClassification,
  ProjectEvidence,
  ProjectMembership,
  ProjectMilestone,
  ProjectTask,
  ProjectTaskEvent,
  ProjectTaskPriority,
  ProjectTaskStatus,
  ProjectStatus,
  ResearchProject,
} from '../types/projects';
import { getApiErrorMessage } from '../utils/apiErrors';
import './MilestoneDeliverables.css';

const taskStatusLabels: Record<ProjectTaskStatus, string> = {
  todo: 'Por iniciar',
  in_progress: 'En curso',
  in_review: 'En revisión',
  completed: 'Concluida',
};

const classificationLabels: Record<EvidenceClassification, string> = {
  public: 'Pública',
  internal: 'Interna',
  confidential: 'Confidencial',
};

interface TaskEditDraft {
  title: string;
  description: string;
  assigned_to: string;
  milestone_id: string;
  priority: ProjectTaskPriority;
  due_date: string;
}

export default function MilestoneDeliverables() {
  const { user, hasRole } = useAuth();
  const isStudent = hasRole('student');
  const [projects, setProjects] = useState<ResearchProject[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [members, setMembers] = useState<ProjectMembership[]>([]);
  const [membershipHistory, setMembershipHistory] = useState<ProjectMembership[]>([]);
  const [milestones, setMilestones] = useState<ProjectMilestone[]>([]);
  const [tasks, setTasks] = useState<ProjectTask[]>([]);
  const [evidences, setEvidences] = useState<ProjectEvidence[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [studentId, setStudentId] = useState('');
  const [projectDraft, setProjectDraft] = useState<{ title: string; description: string } | null>(null);
  const [milestoneDraft, setMilestoneDraft] = useState({ title: '', description: '', target_date: '' });
  const [taskDraft, setTaskDraft] = useState({
    title: '',
    description: '',
    assigned_to: '',
    milestone_id: '',
    priority: 'medium' as ProjectTaskPriority,
    due_date: '',
  });
  const [editingMilestone, setEditingMilestone] = useState<ProjectMilestone | null>(null);
  const [editingTask, setEditingTask] = useState<{ id: string; draft: TaskEditDraft } | null>(null);
  const [uploadTask, setUploadTask] = useState<ProjectTask | null>(null);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadDescription, setUploadDescription] = useState('');
  const [uploadClassification, setUploadClassification] =
    useState<EvidenceClassification>('confidential');
  const [taskHistory, setTaskHistory] = useState<ProjectTaskEvent[] | null>(null);

  const activeProject = projects.find((project) => project.id === selectedProjectId) ?? null;
  const canManage = activeProject?.permissions.manage ?? false;
  const evidenceByTask = useMemo(() => {
    const grouped = new Map<string, ProjectEvidence[]>();
    evidences.forEach((evidence) => {
      grouped.set(evidence.task_id, [...(grouped.get(evidence.task_id) ?? []), evidence]);
    });
    return grouped;
  }, [evidences]);

  const loadProjectData = useCallback(async (
    projectId: string,
    availableProjects: ResearchProject[],
  ) => {
    setLoading(true);
    setError('');
    try {
      const [projectDetail, memberRows, milestoneRows, taskRows, evidenceRows] = await Promise.all([
        projectService.getProject(projectId),
        projectService.getMembers(projectId),
        projectService.getMilestones(projectId),
        projectService.getTasks(projectId),
        projectService.getEvidences(projectId),
      ]);
      setProjects((current) => current.map((project) =>
        project.id === projectId ? projectDetail : project,
      ));
      setMembers(memberRows);
      setMilestones(milestoneRows);
      setTasks(taskRows);
      setEvidences(evidenceRows);

      const currentProject = availableProjects.find((project) => project.id === projectId);
      if (currentProject?.permissions.manage) {
        setMembershipHistory(await projectService.getMembershipHistory(projectId));
      } else {
        setMembershipHistory([]);
      }
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'No fue posible cargar el proyecto desde el servidor.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const initialize = async () => {
      try {
        const projectRows = await projectService.getProjects();
        if (!active) return;
        setProjects(projectRows);
        const initialProjectId = projectRows[0]?.id ?? '';
        setSelectedProjectId(initialProjectId);
        if (initialProjectId) {
          await loadProjectData(initialProjectId, projectRows);
        } else {
          setLoading(false);
        }
      } catch (requestError) {
        if (active) {
          setError(getApiErrorMessage(requestError, 'No fue posible consultar tus proyectos autorizados.'));
          setLoading(false);
        }
      }
    };
    void initialize();

    return () => {
      active = false;
    };
  }, [loadProjectData]);

  const runOperation = async (operation: () => Promise<unknown>, message: string): Promise<boolean> => {
    if (!selectedProjectId) return false;
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      await operation();
      setSuccess(message);
      await loadProjectData(selectedProjectId, projects);
      return true;
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'La operación fue rechazada por el servidor.'));
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleProjectChange = (projectId: string) => {
    setSelectedProjectId(projectId);
    void loadProjectData(projectId, projects);
  };

  const submitMember = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!studentId.trim()) {
      setError('Ingresa el UUID del estudiante que deseas incorporar.');
      return;
    }
    void runOperation(
      () => projectService.addMember(selectedProjectId, studentId.trim()),
      'La membresía se registró en el servidor.',
    ).then((completed) => { if (completed) setStudentId(''); });
  };

  const submitMilestone = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!milestoneDraft.title.trim()) {
      setError('El título del hito es obligatorio.');
      return;
    }
    void runOperation(
      () =>
        projectService.createMilestone(selectedProjectId, {
          title: milestoneDraft.title.trim(),
          description: milestoneDraft.description.trim() || undefined,
          target_date: milestoneDraft.target_date || undefined,
        }),
      'El hito se creó correctamente.',
    ).then((completed) => { if (completed) setMilestoneDraft({ title: '', description: '', target_date: '' }); });
  };

  const submitTask = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!taskDraft.title.trim() || !taskDraft.assigned_to.trim()) {
      setError('El título y el UUID del responsable son obligatorios.');
      return;
    }
    void runOperation(
      () =>
        projectService.createTask(selectedProjectId, {
          title: taskDraft.title.trim(),
          description: taskDraft.description.trim() || undefined,
          assigned_to: taskDraft.assigned_to.trim(),
          milestone_id: taskDraft.milestone_id || null,
          priority: taskDraft.priority,
          due_date: taskDraft.due_date || undefined,
        }),
      'La tarea se creó y asignó correctamente.',
    ).then((completed) => {
      if (completed) {
        setTaskDraft({
          title: '',
          description: '',
          assigned_to: '',
          milestone_id: '',
          priority: 'medium',
          due_date: '',
        });
      }
    });
  };

  const submitEvidence = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!uploadTask || !uploadFile) {
      setError('Selecciona el archivo de evidencia que deseas cargar.');
      return;
    }
    if (uploadFile.size > 20 * 1024 * 1024) {
      setError('El archivo no puede superar 20 MB.');
      return;
    }
    void runOperation(
      () =>
        projectService.uploadEvidence(selectedProjectId, uploadTask.id, {
          file: uploadFile,
          description: uploadDescription.trim(),
          classification: isStudent ? 'confidential' : uploadClassification,
        }),
      'La evidencia quedó almacenada de forma privada y registrada en el servidor.',
    ).then((completed) => {
      if (!completed) return;
      setUploadTask(null);
      setUploadFile(null);
      setUploadDescription('');
    });
  };

  const saveMilestone = () => {
    if (!editingMilestone) return;
    void runOperation(
      () =>
        projectService.updateMilestone(selectedProjectId, editingMilestone.id, {
          title: editingMilestone.title,
          description: editingMilestone.description,
          target_date: editingMilestone.target_date,
        }),
      'Los cambios del hito se guardaron.',
    ).then((completed) => { if (completed) setEditingMilestone(null); });
  };

  const saveProject = () => {
    if (!projectDraft || !activeProject) return;
    if (!projectDraft.title.trim()) {
      setError('El título del proyecto es obligatorio.');
      return;
    }
    void runOperation(
      () =>
        projectService.updateProject(activeProject.id, {
          title: projectDraft.title.trim(),
          description: projectDraft.description.trim() || null,
        }),
      'La información permitida del proyecto se actualizó.',
    ).then((completed) => {
      if (!completed) return;
      setProjectDraft(null);
      setProjects((current) => current.map((project) =>
        project.id === activeProject.id
          ? { ...project, title: projectDraft.title.trim(), description: projectDraft.description.trim() || null }
          : project,
      ));
    });
  };

  const saveTask = () => {
    if (!editingTask) return;
    void runOperation(
      () =>
        projectService.updateTask(selectedProjectId, editingTask.id, {
          title: editingTask.draft.title,
          description: editingTask.draft.description,
          assigned_to: editingTask.draft.assigned_to,
          milestone_id: editingTask.draft.milestone_id || null,
          priority: editingTask.draft.priority,
          due_date: editingTask.draft.due_date || null,
        }),
      'Los cambios de la tarea se guardaron.',
    ).then((completed) => { if (completed) setEditingTask(null); });
  };

  const handleStatusChange = (task: ProjectTask, status: ProjectTaskStatus) => {
    void runOperation(
      () => projectService.updateTaskStatus(selectedProjectId, task.id, status),
      'El estado de la tarea se actualizó.',
    );
  };

  const showTaskHistory = async (task: ProjectTask) => {
    setError('');
    try {
      setTaskHistory(await projectService.getTaskHistory(selectedProjectId, task.id));
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'No fue posible consultar el historial de la tarea.'));
    }
  };

  const downloadEvidence = async (evidence: ProjectEvidence) => {
    setError('');
    try {
      await projectService.downloadEvidence(evidence);
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'No fue posible descargar la evidencia autorizada.'));
    }
  };

  return (
    <div className="deliverables-container">
      <header className="deliverables-header">
        <div>
          <span className="eyebrow">SEGUIMIENTO DE PROYECTOS</span>
          <h1>Proyectos, hitos y evidencias</h1>
          <p className="proposals-subtitle">
            Datos cargados desde ResearchFlow. El acceso a cada recurso se valida nuevamente en Laravel.
          </p>
        </div>
        {projects.length > 0 && (
          <label>
            Proyecto
            <select
              className="filter-select"
              value={selectedProjectId}
              onChange={(event) => handleProjectChange(event.target.value)}
            >
              {projects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.code} · {project.title}
                </option>
              ))}
            </select>
          </label>
        )}
      </header>

      {error && <div className="project-alert error" role="alert">{error}</div>}
      {success && <div className="project-alert success" role="status">{success}</div>}

      {loading && <div className="empty-state" role="status">Cargando datos autorizados…</div>}
      {!loading && projects.length === 0 && (
        <div className="empty-state">
          <h3>No tienes proyectos disponibles</h3>
          <p>Los proyectos aparecen cuando una propuesta es activada conforme a BR-01 o cuando tienes una membresía activa.</p>
        </div>
      )}

      {!loading && activeProject && (
        <>
          <section className="project-select-card">
            <div className="project-select-info">
              <span className="project-status-label">{activeProject.code} · {activeProject.status}</span>
              <h3>{activeProject.title}</h3>
              <p>
                Responsable: {activeProject.principal_investigator.name} · Institución:{' '}
                {activeProject.institution.name} · Revisión aprobada #{activeProject.source_revision.revision_number}
              </p>
              <small>Activado el {new Date(activeProject.activated_at).toLocaleString('es-MX')}</small>
            </div>
            {canManage && projectDraft && (
              <form className="project-form" onSubmit={(event) => { event.preventDefault(); saveProject(); }}>
                <label>Título<input value={projectDraft.title} onChange={(event) => setProjectDraft({ ...projectDraft, title: event.target.value })} required maxLength={255} /></label>
                <label>Descripción<textarea value={projectDraft.description} onChange={(event) => setProjectDraft({ ...projectDraft, description: event.target.value })} /></label>
                <button className="btn-confirm" disabled={saving}>Guardar información</button>
              </form>
            )}
            {canManage && !projectDraft && (
              <button
                type="button"
                className="btn-action"
                onClick={() => setProjectDraft({
                  title: activeProject.title,
                  description: activeProject.description ?? '',
                })}
              >
                Editar información
              </button>
            )}
            {canManage && activeProject.status === 'active' && (
              <label>
                Estado del proyecto
                <select
                  className="filter-select"
                  value={activeProject.status}
                  disabled={saving}
                  onChange={(event) => {
                    const status = event.target.value as ProjectStatus;
                    if (window.confirm(`¿Cambiar el estado del proyecto a «${status}»?`)) {
                      void runOperation(
                        () => projectService.updateProject(activeProject.id, { status }),
                        'El estado del proyecto se actualizó.',
                      ).then((completed) => {
                        if (completed) {
                          setProjects((current) => current.map((project) =>
                            project.id === activeProject.id ? { ...project, status } : project,
                          ));
                        }
                      });
                    }
                  }}
                >
                  <option value="active">Activo</option>
                  <option value="suspended">Suspendido</option>
                  <option value="completed">Concluido</option>
                </select>
              </label>
            )}
          </section>

          <section className="project-panel">
            <div className="project-section-heading">
              <div><h2>Integrantes activos</h2><p>El acceso de estudiantes depende de membresías vigentes.</p></div>
            </div>
            {members.length === 0 ? <p className="empty-inline">No hay integrantes estudiantiles activos.</p> : (
              <div className="project-member-list">
                {members.map((member) => (
                  <div className="project-member" key={member.id}>
                    <div><strong>{member.name}</strong><small>{member.email} · Incorporado {new Date(member.joined_at).toLocaleDateString('es-MX')} por {member.added_by_name ?? member.added_by}</small></div>
                    {canManage && activeProject.status === 'active' && (
                      <button
                        type="button"
                        className="btn-action danger"
                        disabled={saving}
                        onClick={() => {
                          if (window.confirm(`¿Desactivar la membresía de ${member.name}? Su acceso se revocará inmediatamente.`)) {
                            void runOperation(
                              () => projectService.deactivateMember(activeProject.id, member.id),
                              'La membresía se desactivó; el acceso a recursos protegidos quedó revocado.',
                            );
                          }
                        }}
                      >
                        Desactivar
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
            {canManage && (
              <form className="project-form inline-form" onSubmit={submitMember}>
                <label>UUID del estudiante activo
                  <input value={studentId} onChange={(event) => setStudentId(event.target.value)} required />
                </label>
                <button className="btn-confirm" disabled={saving}>Incorporar estudiante</button>
              </form>
            )}
            {canManage && membershipHistory.some((membership) => membership.status === 'revoked') && (
              <div className="project-history-list">
                <h3>Historial de membresías</h3>
                {membershipHistory.filter((membership) => membership.status === 'revoked').map((membership) => (
                  <div className="project-member" key={membership.id}>
                    <div><strong>{membership.name}</strong><small>Agregada por {membership.added_by_name ?? membership.added_by} · Revocada {membership.revoked_at ? new Date(membership.revoked_at).toLocaleString('es-MX') : ''} por {membership.revoked_by_name ?? membership.revoked_by}</small></div>
                    <button
                      type="button"
                      className="btn-action"
                      disabled={saving || activeProject.status !== 'active'}
                      onClick={() => void runOperation(
                        () => projectService.reactivateMember(activeProject.id, membership.id),
                        'Se creó un nuevo periodo de membresía activa.',
                      )}
                    >
                      Reactivar
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="project-panel">
            <div className="project-section-heading">
              <div><h2>Hitos</h2><p>El cumplimiento y porcentaje se calculan a partir de las tareas relacionadas.</p></div>
            </div>
            {milestones.length === 0 ? <p className="empty-inline">Todavía no hay hitos definidos.</p> : (
              <div className="milestones-track">
                {milestones.map((milestone) => (
                  <article className="milestone-card" key={milestone.id}>
                    {editingMilestone?.id === milestone.id ? (
                      <div className="project-form">
                        <label>Título<input value={editingMilestone.title} onChange={(event) => setEditingMilestone({ ...editingMilestone, title: event.target.value })} /></label>
                        <label>Descripción<textarea value={editingMilestone.description ?? ''} onChange={(event) => setEditingMilestone({ ...editingMilestone, description: event.target.value })} /></label>
                        <label>Fecha objetivo<input type="date" value={editingMilestone.target_date ?? ''} onChange={(event) => setEditingMilestone({ ...editingMilestone, target_date: event.target.value })} /></label>
                        <button type="button" className="btn-confirm" disabled={saving} onClick={saveMilestone}>Guardar hito</button>
                      </div>
                    ) : (
                      <>
                        <div className="ms-top"><span className={`status-badge ${milestone.status}`}>{milestone.status}</span><span>{milestone.target_date ?? 'Sin fecha'}</span></div>
                        <h3>{milestone.title}</h3><p className="ms-desc">{milestone.description || 'Sin descripción.'}</p>
                        <div><span>Avance {milestone.progress_percent}% ({milestone.completed_task_count}/{milestone.task_count})</span><div className="ms-progress-bar-wrap"><div className="ms-progress-fill" style={{ width: `${milestone.progress_percent}%` }} /></div></div>
                        {canManage && activeProject.status === 'active' && <button type="button" className="btn-action" onClick={() => setEditingMilestone(milestone)}>Editar hito</button>}
                      </>
                    )}
                  </article>
                ))}
              </div>
            )}
            {canManage && activeProject.status === 'active' && (
              <form className="project-form project-form-grid" onSubmit={submitMilestone}>
                <h3>Crear hito</h3>
                <label>Título<input value={milestoneDraft.title} onChange={(event) => setMilestoneDraft({ ...milestoneDraft, title: event.target.value })} required maxLength={180} /></label>
                <label>Fecha objetivo<input type="date" value={milestoneDraft.target_date} onChange={(event) => setMilestoneDraft({ ...milestoneDraft, target_date: event.target.value })} /></label>
                <label className="wide-field">Descripción<textarea value={milestoneDraft.description} onChange={(event) => setMilestoneDraft({ ...milestoneDraft, description: event.target.value })} /></label>
                <button className="btn-confirm" disabled={saving}>Crear hito</button>
              </form>
            )}
          </section>

          <section className="project-panel tasks-section">
            <div className="project-section-heading">
              <div><h2>Tareas y seguimiento</h2><p>Los estudiantes solo ven tareas asignadas y solo pueden cambiar su estado.</p></div>
            </div>
            {tasks.length === 0 ? <p className="empty-inline">No hay tareas disponibles para tu cuenta en este proyecto.</p> : (
              <div className="project-task-list">
                {tasks.map((task) => (
                  <article className="project-task-card" key={task.id}>
                    {editingTask?.id === task.id ? (
                      <div className="project-form project-form-grid">
                        <label>Título<input value={editingTask.draft.title} onChange={(event) => setEditingTask({ ...editingTask, draft: { ...editingTask.draft, title: event.target.value } })} /></label>
                        <label>UUID responsable<input value={editingTask.draft.assigned_to} onChange={(event) => setEditingTask({ ...editingTask, draft: { ...editingTask.draft, assigned_to: event.target.value } })} /></label>
                        <label>Hito<select value={editingTask.draft.milestone_id} onChange={(event) => setEditingTask({ ...editingTask, draft: { ...editingTask.draft, milestone_id: event.target.value } })}><option value="">Sin hito</option>{milestones.map((milestone) => <option key={milestone.id} value={milestone.id}>{milestone.title}</option>)}</select></label>
                        <label>Prioridad<select value={editingTask.draft.priority} onChange={(event) => setEditingTask({ ...editingTask, draft: { ...editingTask.draft, priority: event.target.value as ProjectTaskPriority } })}><option value="low">Baja</option><option value="medium">Media</option><option value="high">Alta</option></select></label>
                        <label>Fecha límite<input type="date" value={editingTask.draft.due_date} onChange={(event) => setEditingTask({ ...editingTask, draft: { ...editingTask.draft, due_date: event.target.value } })} /></label>
                        <label className="wide-field">Descripción<textarea value={editingTask.draft.description} onChange={(event) => setEditingTask({ ...editingTask, draft: { ...editingTask.draft, description: event.target.value } })} /></label>
                        <button type="button" className="btn-confirm" disabled={saving} onClick={saveTask}>Guardar tarea</button>
                      </div>
                    ) : (
                      <>
                        <div className="task-card-heading">
                          <div><h3>{task.title}</h3><p>{task.description || 'Sin descripción.'}</p></div>
                          <span className="status-badge">{taskStatusLabels[task.status]}</span>
                        </div>
                        <div className="task-card-meta">
                          <span>Responsable: {task.assignee.name}</span><span>Prioridad: {task.priority}</span><span>Fecha: {task.due_date ?? 'Sin fecha'}</span>
                          <span>Hito: {milestones.find((item) => item.id === task.milestone_id)?.title ?? 'Sin hito'}</span>
                        </div>
                        <div className="task-card-actions">
                          {(canManage || (isStudent && task.assigned_to === user?.id)) && (
                            <label>Estado
                              <select className="task-status-select" value={task.status} disabled={saving || activeProject.status !== 'active'} onChange={(event) => handleStatusChange(task, event.target.value as ProjectTaskStatus)}>
                                {Object.entries(taskStatusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                              </select>
                            </label>
                          )}
                          {canManage && activeProject.status === 'active' && <button type="button" className="btn-action" onClick={() => setEditingTask({ id: task.id, draft: { title: task.title, description: task.description ?? '', assigned_to: task.assigned_to, milestone_id: task.milestone_id ?? '', priority: task.priority, due_date: task.due_date ?? '' } })}>Editar tarea</button>}
                          {(canManage || (isStudent && task.assigned_to === user?.id)) && <button type="button" className="btn-action" onClick={() => void showTaskHistory(task)}>Historial</button>}
                          {isStudent && task.assigned_to === user?.id && activeProject.status === 'active' && <button type="button" className="btn-action primary-submit" onClick={() => { setUploadTask(task); setUploadFile(null); setUploadDescription(''); setUploadClassification('confidential'); }}>Entregar evidencia</button>}
                          {canManage && activeProject.status === 'active' && <button type="button" className="btn-action primary-submit" onClick={() => { setUploadTask(task); setUploadFile(null); setUploadDescription(''); setUploadClassification('confidential'); }}>Registrar evidencia</button>}
                        </div>
                        {(evidenceByTask.get(task.id) ?? []).length > 0 && (
                          <ul className="evidence-list">
                            {(evidenceByTask.get(task.id) ?? []).map((evidence) => (
                              <li key={evidence.id}>
                                <span><strong>{evidence.file_name}</strong> · {classificationLabels[evidence.classification]} · {evidence.uploader_name ?? 'Usuario'} · {new Date(evidence.uploaded_at).toLocaleString('es-MX')}</span>
                                <button type="button" className="btn-action" onClick={() => void downloadEvidence(evidence)}>Descargar protegido</button>
                              </li>
                            ))}
                          </ul>
                        )}
                      </>
                    )}
                  </article>
                ))}
              </div>
            )}
            {canManage && activeProject.status === 'active' && (
              <form className="project-form project-form-grid" onSubmit={submitTask}>
                <h3>Crear tarea</h3>
                <label>Título<input value={taskDraft.title} onChange={(event) => setTaskDraft({ ...taskDraft, title: event.target.value })} required maxLength={180} /></label>
                <label>UUID responsable<input value={taskDraft.assigned_to} onChange={(event) => setTaskDraft({ ...taskDraft, assigned_to: event.target.value })} required /></label>
                <label>Hito<select value={taskDraft.milestone_id} onChange={(event) => setTaskDraft({ ...taskDraft, milestone_id: event.target.value })}><option value="">Sin hito</option>{milestones.map((milestone) => <option key={milestone.id} value={milestone.id}>{milestone.title}</option>)}</select></label>
                <label>Prioridad<select value={taskDraft.priority} onChange={(event) => setTaskDraft({ ...taskDraft, priority: event.target.value as ProjectTaskPriority })}><option value="low">Baja</option><option value="medium">Media</option><option value="high">Alta</option></select></label>
                <label>Fecha límite<input type="date" value={taskDraft.due_date} onChange={(event) => setTaskDraft({ ...taskDraft, due_date: event.target.value })} /></label>
                <label className="wide-field">Descripción<textarea value={taskDraft.description} onChange={(event) => setTaskDraft({ ...taskDraft, description: event.target.value })} /></label>
                <button className="btn-confirm" disabled={saving}>Crear y asignar tarea</button>
              </form>
            )}
          </section>

          <section className="project-panel">
            <div className="project-section-heading">
              <div><h2>Evidencias y entregables autorizados</h2><p>Los metadatos y archivos se filtran por la clasificación, el alcance y la membresía vigentes.</p></div>
            </div>
            {evidences.length === 0 ? <p className="empty-inline">No hay evidencias disponibles para tu cuenta.</p> : (
              <ul className="evidence-list">
                {evidences.map((evidence) => (
                  <li key={evidence.id}>
                    <span><strong>{evidence.file_name}</strong> · {classificationLabels[evidence.classification]} · Tarea: {tasks.find((task) => task.id === evidence.task_id)?.title ?? evidence.task_id} · {evidence.uploader_name ?? 'Usuario'} · {new Date(evidence.uploaded_at).toLocaleString('es-MX')}</span>
                    <button type="button" className="btn-action" onClick={() => void downloadEvidence(evidence)}>Descargar protegido</button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}

      {uploadTask && (
        <div className="coordinator-modal-overlay" onClick={() => setUploadTask(null)}>
          <form className="coordinator-modal-box project-form" onSubmit={submitEvidence} onClick={(event) => event.stopPropagation()}>
            <h2>Entregar evidencia: {uploadTask.title}</h2>
            <label>Archivo (PDF, Office, imagen, TXT o CSV; máximo 20 MB)
              <input type="file" accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.png,.jpg,.jpeg,.txt,.csv" required onChange={(event) => setUploadFile(event.target.files?.[0] ?? null)} />
            </label>
            <label>Descripción<textarea value={uploadDescription} onChange={(event) => setUploadDescription(event.target.value)} maxLength={5000} /></label>
            {!isStudent && <label>Clasificación<select value={uploadClassification} onChange={(event) => setUploadClassification(event.target.value as EvidenceClassification)}><option value="public">Pública</option><option value="internal">Interna</option><option value="confidential">Confidencial</option></select></label>}
            {isStudent && <p>La evidencia estudiantil se clasifica como confidencial y solo es accesible para el responsable del proyecto y la persona asignada a esta tarea con membresía activa.</p>}
            <div className="modal-bottom-actions">
              <button type="button" className="btn-cancel" onClick={() => setUploadTask(null)}>Cancelar</button>
              <button type="submit" className="btn-confirm" disabled={saving}>{saving ? 'Cargando…' : 'Subir evidencia'}</button>
            </div>
          </form>
        </div>
      )}

      {taskHistory && (
        <div className="coordinator-modal-overlay" onClick={() => setTaskHistory(null)}>
          <div className="coordinator-modal-box" onClick={(event) => event.stopPropagation()}>
            <h2>Historial de tarea</h2>
            {taskHistory.length === 0 ? <p>No hay modificaciones registradas.</p> : (
              <ol className="task-history-list">
                {taskHistory.map((event) => <li key={event.id}><strong>{event.action}</strong> · {event.actor_name ?? 'Usuario'} · {new Date(event.created_at).toLocaleString('es-MX')}<pre>{JSON.stringify(event.changes, null, 2)}</pre></li>)}
              </ol>
            )}
            <button type="button" className="btn-cancel" onClick={() => setTaskHistory(null)}>Cerrar</button>
          </div>
        </div>
      )}
    </div>
  );
}
