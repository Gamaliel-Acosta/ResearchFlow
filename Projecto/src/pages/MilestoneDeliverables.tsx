import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/useAuth';
import { projectService } from '../services/projectService';
import { isDemoModeEnabled } from '../config/demoMode';
import {
  checkStudentConfidentialAccess,
  type ProjectMilestone,
  type ProjectTask,
  type ResearchProject,
  type TaskStatus,
} from '../types/proposals';
import { getApiErrorMessage } from '../utils/apiErrors';
import './MilestoneDeliverables.css';

const taskStatusLabels: Record<TaskStatus, { label: string; class: string }> = {
  todo: { label: 'Por iniciar', class: 'draft' },
  in_progress: { label: 'En curso', class: 'in_review' },
  in_review: { label: 'En revisión', class: 'submitted' },
  completed: { label: 'Concluida', class: 'approved' },
};

export default function MilestoneDeliverables() {
  const { user, hasRole } = useAuth();
  const isStudent = hasRole('student');
  const isResearcher = hasRole('researcher');
  const isCoordinator = hasRole('coordinator');
  const isDemoMode = isDemoModeEnabled();

  const [projects, setProjects] = useState<ResearchProject[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [milestones, setMilestones] = useState<ProjectMilestone[]>([]);
  const [tasks, setTasks] = useState<ProjectTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Student: Upload Evidence Modal
  const [uploadTask, setUploadTask] = useState<ProjectTask | null>(null);
  const [evidenceFile, setEvidenceFile] = useState<File | null>(null);
  const [evidenceDescription, setEvidenceDescription] = useState('');
  const [isConfidentialUpload, setIsConfidentialUpload] = useState(true);
  const [uploading, setUploading] = useState(false);

  // Researcher / Coordinator: Validate Evidence Modal
  const [validatingTask, setValidatingTask] = useState<ProjectTask | null>(null);
  const [validationFeedback, setValidationFeedback] = useState('');
  const [validating, setValidating] = useState(false);

  const loadProjectData = useCallback(async (projectId: string) => {
    try {
      setLoading(true);
      setError('');
      const [msData, taskData] = await Promise.all([
        projectService.getMilestones(projectId),
        projectService.getTasks(projectId),
      ]);
      setMilestones(msData);
      setTasks(taskData);
    } catch (err) {
      setError(
        getApiErrorMessage(
          err,
          'No fue posible cargar los hitos y tareas del proyecto desde el servidor.',
        ),
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;

    const initialize = async () => {
      if (!isDemoMode) {
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        setError('');
        const prjs = await projectService.getProjects();
        if (!active) return;
        setProjects(prjs);
        if (prjs.length > 0) {
          const initialId = prjs[0].id;
          setSelectedProjectId(initialId);
          const [msData, taskData] = await Promise.all([
            projectService.getMilestones(initialId),
            projectService.getTasks(initialId),
          ]);
          if (active) {
            setMilestones(msData);
            setTasks(taskData);
          }
        }
      } catch (err) {
        if (active) {
          setError(
            getApiErrorMessage(
              err,
              'No fue posible obtener los proyectos autorizados desde el backend.',
            ),
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    void initialize();

    return () => {
      active = false;
    };
  }, [isDemoMode]);

  const handleProjectChange = (projectId: string) => {
    setSelectedProjectId(projectId);
    void loadProjectData(projectId);
  };

  const handleStatusChange = async (taskId: string, newStatus: TaskStatus) => {
    try {
      setError('');
      await projectService.updateTaskStatus(taskId, newStatus);
      setSuccess('Estado de la tarea actualizado y confirmado en el servidor.');
      void loadProjectData(selectedProjectId);
    } catch (err) {
      setError(
        getApiErrorMessage(
          err,
          'No fue posible actualizar el estado de la tarea en el backend.',
        ),
      );
    }
  };

  const handleUploadEvidence = async () => {
    if (!uploadTask || !evidenceFile) {
      alert('Por favor selecciona un archivo de evidencia.');
      return;
    }
    if (!evidenceDescription.trim()) {
      alert('Ingresa una breve descripción técnica del entregable.');
      return;
    }

    setUploading(true);
    setError('');

    try {
      await projectService.uploadDeliverableEvidence(uploadTask.id, {
        file: evidenceFile,
        description: evidenceDescription.trim(),
        submittedByName: user?.name || 'Estudiante Asignado',
        isConfidential: isConfidentialUpload,
      });
      setSuccess('Evidencia cargada con éxito y confirmada por el servidor.');
      setUploadTask(null);
      setEvidenceFile(null);
      setEvidenceDescription('');
      void loadProjectData(selectedProjectId);
    } catch (err) {
      setError(
        getApiErrorMessage(
          err,
          'No fue posible registrar la evidencia. El backend no confirmó la carga.',
        ),
      );
    } finally {
      setUploading(false);
    }
  };

  const handleValidateEvidence = async (approved: boolean) => {
    if (!validatingTask) return;
    if (!approved && !validationFeedback.trim()) {
      alert('Debes justificar los motivos por los cuales se solicitan ajustes en la evidencia.');
      return;
    }

    setValidating(true);
    setError('');

    try {
      await projectService.validateDeliverable(
        validatingTask.id,
        approved,
        validationFeedback.trim() || 'Evidencia validada y conforme a los requisitos.',
      );
      setSuccess(
        approved
          ? 'Entregable validado y confirmado por el servidor institucional.'
          : 'Observaciones registradas en el servidor.',
      );
      setValidatingTask(null);
      setValidationFeedback('');
      void loadProjectData(selectedProjectId);
    } catch (err) {
      setError(
        getApiErrorMessage(
          err,
          'No fue posible validar la evidencia en el backend. La operación fue rechazada.',
        ),
      );
    } finally {
      setValidating(false);
    }
  };

  const activeProject = projects.find((p) => p.id === selectedProjectId);

  if (!isDemoMode) {
    return (
      <div className="deliverables-container">
        <div className="deliverables-header">
          <div>
            <span className="eyebrow">MÓDULO PENDIENTE</span>
            <h1>Proyectos, hitos y evidencias</h1>
            <p className="proposals-subtitle">
              El backend todavía no implementa proyectos, membresías, tareas ni evidencias.
              BR-02 no está disponible ni puede validarse en esta versión.
            </p>
          </div>
        </div>
        <div role="status">
          Esta pantalla no solicita ni muestra recursos simulados en modo real. El acceso
          confidencial deberá implementarse y autorizarse en el servidor cuando existan esos
          módulos.
        </div>
      </div>
    );
  }

  // Verificación de la Regla BR-02
  const studentAccess = isStudent && activeProject
    ? checkStudentConfidentialAccess(activeProject, user?.email)
    : { hasAccess: true };

  return (
    <div className="deliverables-container">
      <div className="deliverables-header">
        <div>
          <span className="eyebrow">SEGUIMIENTO DE ENTREGABLES Y CONTROL</span>
          <h1>Hitos y Entregables del Proyecto</h1>
          <p className="proposals-subtitle">
            {isStudent
              ? 'Tus tareas asignadas, avance de hitos y repositorio de evidencias autorizadas.'
              : 'Supervisión técnica, validación de evidencias y cronograma institucional.'}
          </p>
        </div>
      </div>

      <div role="status">
        Modo demostración: los proyectos, tareas y evidencias siguientes son datos ficticios y no
        representan autorización ni persistencia del backend.
      </div>

      {success && (
        <div style={{ background: '#ecfdf5', color: '#065f46', padding: '12px 16px', borderRadius: '8px', border: '1px solid #a7f3d0' }}>
          {success}
        </div>
      )}

      {error && (
        <div style={{ background: '#fef2f2', color: '#991b1b', padding: '12px 16px', borderRadius: '8px', border: '1px solid #fecaca' }}>
          {error}
        </div>
      )}

      {/* Selector de Proyecto */}
      {projects.length > 0 && activeProject && (
        <div className="project-select-card">
          <div className="project-select-info">
            <span style={{ fontSize: '11px', fontWeight: 700, color: '#277e82' }}>
              {activeProject.code} · PROYECTO AUTORIZADO
            </span>
            <h3>{activeProject.title}</h3>
            <p>
              Investigador responsable: {activeProject.principalInvestigatorName} · Vigencia:{' '}
              {activeProject.startDate} al {activeProject.endDate}
            </p>
          </div>

          <div>
            <label style={{ fontSize: '11px', fontWeight: 600, color: '#64748b', display: 'block', marginBottom: '4px' }}>
              Cambiar proyecto activo:
            </label>
            <select
              className="filter-select"
              value={selectedProjectId}
              onChange={(e) => handleProjectChange(e.target.value)}
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} - {p.title.slice(0, 35)}...
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {/* Alerta de Regla BR-02 para Estudiantes con Membresía Inactiva */}
      {isStudent && !studentAccess.hasAccess && (
        <div style={{ background: '#fffbeb', border: '1px solid #fde68a', borderRadius: '10px', padding: '16px 20px', color: '#92400e' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 700, fontSize: '12px', marginBottom: '4px' }}>
            <span>⚠️ REGLA INSTITUCIONAL BR-02 · RESTRICCIÓN DE CONFIDENCIALIDAD</span>
          </div>
          <p style={{ margin: '0 0 6px', fontSize: '13px' }}>
            {studentAccess.reason}
          </p>
          <small style={{ fontSize: '11px', color: '#b45309' }}>
            El acceso y la descarga de evidencias técnicas confidenciales ha sido desactivado
            para tu cuenta en este proyecto hasta que tu membresía sea reactivada por el investigador responsable o coordinador.
          </small>
        </div>
      )}

      {/* Hitos del Proyecto */}
      <div>
        <h3 style={{ margin: '0 0 14px', fontSize: '16px', color: '#101b2d' }}>
          Hitos Programados (Milestones)
        </h3>
        <div className="milestones-track">
          {milestones.map((ms) => (
            <div key={ms.id} className="milestone-card">
              <div className="ms-top">
                <span className={`status-badge ${ms.status === 'completed' ? 'approved' : 'in_review'}`}>
                  {ms.status === 'completed' ? 'Completado' : 'En progreso'}
                </span>
                <span style={{ fontSize: '11px', color: '#64748b' }}>
                  Meta: {ms.targetDate}
                </span>
              </div>
              <h4>{ms.title}</h4>
              <p className="ms-desc">{ms.description}</p>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', marginBottom: '4px', color: '#64748b' }}>
                  <span>Avance</span>
                  <strong>{ms.progressPercent}%</strong>
                </div>
                <div className="ms-progress-bar-wrap">
                  <div
                    className="ms-progress-fill"
                    style={{ width: `${ms.progressPercent}%` }}
                  />
                </div>
              </div>
              <div className="ms-footer">
                <span>Responsable:</span>
                <strong>{ms.responsibleName}</strong>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Tareas y Entregables */}
      <div className="tasks-section">
        <h3 style={{ margin: '8px 0 2px', fontSize: '16px', color: '#101b2d' }}>
          Tareas y Carga de Evidencias Técnicas
        </h3>

        <div className="table-card">
          {loading ? (
            <div className="empty-state">
              <p>Cargando tareas...</p>
            </div>
          ) : tasks.length === 0 ? (
            <div className="empty-state">
              <h3>No hay tareas registradas en este proyecto</h3>
              <p>El servidor no devolvió tareas activas para este proyecto.</p>
            </div>
          ) : (
            <table className="proposals-table">
              <thead>
                <tr>
                  <th>Tarea y Descripción</th>
                  <th>Asignado a</th>
                  <th>Prioridad</th>
                  <th>Fecha Límite</th>
                  <th>Estado</th>
                  <th>Evidencia Documental</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {tasks.map((task) => {
                  const isAssignedToCurrent =
                    task.assignedToUser.email.toLowerCase() === user?.email?.toLowerCase();
                  const canEditStatus = isAssignedToCurrent || isResearcher || isCoordinator;

                  // Aplicación de BR-02 sobre la evidencia de esta tarea
                  const isConfidentialItem = Boolean(task.isConfidential || task.deliverableEvidence?.isConfidential);
                  const isBlockedByBR02 = isStudent && isConfidentialItem && !studentAccess.hasAccess;

                  return (
                    <tr key={task.id}>
                      <td className="proposal-title-cell" style={{ maxWidth: '300px' }}>
                        <strong>{task.title}</strong>
                        {isConfidentialItem && (
                          <span style={{ display: 'inline-block', fontSize: '10px', background: '#fee2e2', color: '#991b1b', padding: '1px 6px', borderRadius: '4px', marginTop: '2px', fontWeight: 650 }}>
                            🔒 Confidencial
                          </span>
                        )}
                        <small>{task.description}</small>
                      </td>
                      <td>
                        <strong>{task.assignedToUser.name}</strong>
                        <div style={{ fontSize: '11px', color: '#64748b' }}>
                          ({task.assignedToUser.role})
                        </div>
                      </td>
                      <td>
                        <span className={`task-priority-tag ${task.priority}`}>
                          {task.priority === 'high' ? 'Alta' : task.priority === 'medium' ? 'Media' : 'Baja'}
                        </span>
                      </td>
                      <td>{task.dueDate}</td>
                      <td>
                        {canEditStatus ? (
                          <select
                            className="task-status-select"
                            value={task.status}
                            onChange={(e) =>
                              void handleStatusChange(task.id, e.target.value as TaskStatus)
                            }
                          >
                            <option value="todo">Por iniciar</option>
                            <option value="in_progress">En curso</option>
                            <option value="in_review">En revisión</option>
                            <option value="completed">Concluida</option>
                          </select>
                        ) : (
                          <span className={`status-badge ${taskStatusLabels[task.status]?.class || 'draft'}`}>
                            {taskStatusLabels[task.status]?.label || task.status}
                          </span>
                        )}
                      </td>
                      <td>
                        {isBlockedByBR02 ? (
                          <span style={{ color: '#b91c1c', fontSize: '11px', fontWeight: 600 }}>
                            🔒 Bloqueado por regla BR-02 (Membresía inactiva)
                          </span>
                        ) : task.deliverableEvidence ? (
                          <div>
                            <span
                              className={`evidence-tag ${task.deliverableEvidence.validationStatus}`}
                            >
                              {task.deliverableEvidence.validationStatus === 'approved'
                                ? '✓ Validado'
                                : task.deliverableEvidence.validationStatus === 'pending'
                                ? '⏳ En revisión'
                                : '⚠ Observado'}
                            </span>
                            <div style={{ fontSize: '11px', marginTop: '4px', color: '#475569' }}>
                              📎 {task.deliverableEvidence.fileName} ({task.deliverableEvidence.fileSize})
                            </div>
                            {task.deliverableEvidence.feedback && (
                              <div style={{ fontSize: '11px', color: '#047857', fontStyle: 'italic', marginTop: '2px' }}>
                                Nota: {task.deliverableEvidence.feedback}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span style={{ color: '#94a3b8', fontSize: '12px' }}>
                            Sin evidencia cargada
                          </span>
                        )}
                      </td>
                      <td>
                        <div className="table-actions">
                          {isAssignedToCurrent && (
                            <button
                              type="button"
                              className="btn-action primary-submit"
                              disabled={isBlockedByBR02}
                              title={
                                isBlockedByBR02
                                  ? 'Carga de evidencia bloqueada por regla BR-02 (membresía inactiva).'
                                  : undefined
                              }
                              onClick={() => {
                                setUploadTask(task);
                                setEvidenceDescription('');
                                setEvidenceFile(null);
                                setIsConfidentialUpload(Boolean(task.isConfidential));
                              }}
                            >
                              {task.deliverableEvidence ? 'Reemplazar evidencia' : 'Subir evidencia'}
                            </button>
                          )}

                          {(isResearcher || isCoordinator) && task.deliverableEvidence && (
                            <button
                              type="button"
                              className="btn-action"
                              onClick={() => {
                                setValidatingTask(task);
                                setValidationFeedback(task.deliverableEvidence?.feedback || '');
                              }}
                            >
                              Validar
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Modal Carga de Evidencia */}
      {uploadTask && (
        <div className="modal-overlay" onClick={() => setUploadTask(null)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Cargar Evidencia de Entregable</h2>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setUploadTask(null)}
              >
                ✕
              </button>
            </div>
            <div className="modal-body">
              <div>
                <strong style={{ fontSize: '13px', color: '#101b2d' }}>
                  Tarea: {uploadTask.title}
                </strong>
                <p style={{ margin: '4px 0 0', fontSize: '12px', color: '#64748b' }}>
                  {uploadTask.description}
                </p>
              </div>

              <div className="form-group">
                <label>Descripción del Entregable *</label>
                <textarea
                  placeholder="Detalla los resultados presentados y la justificación técnica..."
                  value={evidenceDescription}
                  onChange={(e) => setEvidenceDescription(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label>Archivo Adjunto (máx. 25 MB) *</label>
                <label className="file-upload-box">
                  <svg className="upload-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                    <polyline points="17 8 12 3 7 8" />
                    <line x1="12" y1="3" x2="12" y2="15" />
                  </svg>
                  <div>
                    {evidenceFile ? (
                      <strong>{evidenceFile.name} ({(evidenceFile.size / (1024 * 1024)).toFixed(2)} MB)</strong>
                    ) : (
                      <span>Haz clic para seleccionar el archivo</span>
                    )}
                  </div>
                  <input
                    type="file"
                    onChange={(e) => setEvidenceFile(e.target.files?.[0] || null)}
                  />
                </label>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px' }}>
                <input
                  type="checkbox"
                  id="confidentialCheck"
                  checked={isConfidentialUpload}
                  onChange={(e) => setIsConfidentialUpload(e.target.checked)}
                />
                <label htmlFor="confidentialCheck">
                  Clasificar evidencia como <strong>confidencial (sujeta a membresía activa BR-02)</strong>
                </label>
              </div>
            </div>

            <div className="modal-footer">
              <button
                type="button"
                className="btn-action"
                onClick={() => setUploadTask(null)}
                disabled={uploading}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="btn-action primary-submit"
                onClick={() => void handleUploadEvidence()}
                disabled={uploading}
              >
                {uploading ? 'Enviando a servidor...' : 'Registrar Evidencia en Servidor'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Validación de Evidencia */}
      {validatingTask && validatingTask.deliverableEvidence && (
        <div className="modal-overlay" onClick={() => setValidatingTask(null)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Validar Entregable Técnico</h2>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setValidatingTask(null)}
              >
                ✕
              </button>
            </div>
            <div className="modal-body">
              <div>
                <strong style={{ fontSize: '13px', color: '#101b2d' }}>
                  {validatingTask.title}
                </strong>
                <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>
                  Entregado por: {validatingTask.deliverableEvidence.submittedBy}
                </div>
              </div>

              <div style={{ background: '#f8fafc', padding: '12px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                <span style={{ fontSize: '11px', fontWeight: 700, color: '#475569', display: 'block' }}>
                  ARCHIVO ADJUNTO
                </span>
                <strong style={{ fontSize: '13px' }}>
                  📎 {validatingTask.deliverableEvidence.fileName} ({validatingTask.deliverableEvidence.fileSize})
                </strong>
                <p style={{ margin: '6px 0 0', fontSize: '12px', color: '#334155' }}>
                  {validatingTask.deliverableEvidence.description}
                </p>
              </div>

              <div className="form-group">
                <label>Observaciones de Validación / Retroalimentación</label>
                <textarea
                  placeholder="Fundamentación formal de la validación o ajustes requeridos..."
                  value={validationFeedback}
                  onChange={(e) => setValidationFeedback(e.target.value)}
                />
              </div>
            </div>
            <div className="modal-footer">
              <button
                type="button"
                className="btn-action"
                onClick={() => setValidatingTask(null)}
                disabled={validating}
              >
                Cerrar
              </button>
              <button
                type="button"
                className="btn-action"
                style={{ background: '#fee2e2', color: '#991b1b', borderColor: '#fca5a5' }}
                onClick={() => void handleValidateEvidence(false)}
                disabled={validating}
              >
                Requerir Ajustes
              </button>
              <button
                type="button"
                className="btn-action primary-submit"
                onClick={() => void handleValidateEvidence(true)}
                disabled={validating}
              >
                {validating ? 'Validando en servidor...' : 'Aprobar Entregable'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
