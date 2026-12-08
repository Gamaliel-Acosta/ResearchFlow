import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/useAuth';
import { dashboardService } from '../services/dashboardService';
import { getApiErrorMessage } from '../utils/apiErrors';
import type { DashboardChart, DashboardData } from '../types/dashboard';

const roleLabels: Record<string, string> = {
  researcher: 'Investigador',
  student: 'Estudiante',
  evaluator: 'Evaluador',
  coordinator: 'Coordinador',
  admin: 'Administrador',
};

function formatStatus(status: string): string {
  const labels: Record<string, string> = {
    draft: 'Borrador',
    submitted: 'Enviada',
    assigned: 'Asignada',
    completed: 'Completada',
    pending: 'Pendiente',
    todo: 'Pendiente',
    in_progress: 'En progreso',
    in_review: 'En revisión',
    active: 'Activo',
    suspended: 'Suspendido',
    favorable: 'Favorable',
    requires_changes: 'Requiere cambios',
    unfavorable: 'No favorable',
    public: 'Pública',
    internal: 'Interna',
    confidential: 'Confidencial',
  };

  return labels[status] ?? status;
}

function formatDate(value: string | null): string {
  if (!value) return 'Sin fecha';

  return new Intl.DateTimeFormat('es', {
    dateStyle: 'medium',
  }).format(new Date(value));
}

function EmptyState({ children }: { children: string }) {
  return <p className="dashboard-empty">{children}</p>;
}

function ChartPanel({ chart }: { chart: DashboardChart }) {
  const maximum = Math.max(...chart.items.map((item) => item.value), 0);

  return (
    <article className="panel dashboard-chart-panel">
      <div className="panel-header">
        <div>
          <p className="eyebrow">ESTADÍSTICAS</p>
          <h2>{chart.title}</h2>
        </div>
      </div>
      {maximum === 0 ? (
        <EmptyState>No hay registros para mostrar.</EmptyState>
      ) : (
        <div className="dashboard-chart" role="list" aria-label={chart.title}>
          {chart.items.map((item) => (
            <div className="dashboard-chart-row" key={item.label} role="listitem">
              <span className="dashboard-chart-label">{item.label}</span>
              <span className="dashboard-chart-track">
                <span
                  className="dashboard-chart-bar"
                  style={{ width: `${(item.value / maximum) * 100}%` }}
                />
              </span>
              <strong className="dashboard-chart-value">{item.value}</strong>
            </div>
          ))}
        </div>
      )}
    </article>
  );
}

function DashboardLoading() {
  return (
    <div className="dashboard dashboard-state" role="status" aria-live="polite">
      <div className="dashboard-spinner" />
      <p>Cargando información actual del sistema...</p>
    </div>
  );
}

export default function Dashboard() {
  const { user, hasRole } = useAuth();
  const [snapshot, setSnapshot] = useState<{ userId: string; data: DashboardData } | null>(null);
  const [requestState, setRequestState] = useState<{
    userId: string;
    requestNumber: number;
    loading: boolean;
    error: string;
  }>({ userId: '', requestNumber: -1, loading: true, error: '' });
  const [requestNumber, setRequestNumber] = useState(0);

  useEffect(() => {
    if (!user?.id) return;

    const controller = new AbortController();
    let active = true;

    dashboardService
      .getDashboard(controller.signal)
      .then((data) => {
        if (active) {
          setSnapshot({ userId: user.id, data });
          setRequestState({ userId: user.id, requestNumber, loading: false, error: '' });
        }
      })
      .catch((requestError: unknown) => {
        if (active && !controller.signal.aborted) {
          setRequestState({
            userId: user.id,
            requestNumber,
            loading: false,
            error: getApiErrorMessage(requestError, 'No fue posible cargar el Dashboard.'),
          });
        }
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [user?.id, requestNumber]);

  const data = snapshot && snapshot.userId === user?.id ? snapshot.data : null;
  const requestIsCurrent = requestState.userId === user?.id
    && requestState.requestNumber === requestNumber;
  const loading = !requestIsCurrent || requestState.loading;
  const error = requestIsCurrent ? requestState.error : '';
  const primaryAction = hasRole('admin')
    ? { to: '/status', label: 'Administrar usuarios' }
    : hasRole('researcher')
      ? { to: '/submit', label: 'Gestionar propuestas' }
      : hasRole('student')
        ? { to: '/deliverables', label: 'Ver mis tareas y entregables' }
        : hasRole('evaluator')
          ? { to: '/evaluate', label: 'Revisar evaluaciones' }
          : hasRole('coordinator')
            ? { to: '/evaluate', label: 'Supervisar evaluaciones' }
            : { to: '/ai-assistant', label: 'Consultar Asistente IA' };

  if (loading && !data) return <DashboardLoading />;

  if (!data && error) {
    return (
      <div className="dashboard dashboard-state dashboard-error-state" role="alert">
        <h1>No se pudo cargar el Dashboard</h1>
        <p>{error}</p>
        <button type="button" className="dashboard-retry" onClick={() => setRequestNumber((value) => value + 1)}>
          Reintentar
        </button>
      </div>
    );
  }

  if (!data) return <DashboardLoading />;

  return (
    <div className="dashboard">
      <section className="welcome-row">
        <div>
          <p className="eyebrow">
            PANEL DE CONTROL · {data.roles.map((role) => roleLabels[role] ?? role).join(', ').toUpperCase()}
          </p>
          <h1>Hola, {user?.name}</h1>
          <p className="welcome-description">
            Resumen actualizado con información disponible para tus roles y permisos.
          </p>
        </div>
        <div className="dashboard-actions">
          <button
            type="button"
            className="dashboard-refresh"
            onClick={() => setRequestNumber((value) => value + 1)}
            disabled={loading}
          >
            {loading ? 'Actualizando…' : 'Actualizar'}
          </button>
          <Link className="primary-button" to={primaryAction.to}>
            <span aria-hidden="true">+</span> {primaryAction.label}
          </Link>
        </div>
      </section>

      {error && <p className="dashboard-inline-error" role="alert">{error}</p>}

      {data.metrics.length > 0 ? (
        <section className="metric-grid" aria-label="Indicadores del Dashboard">
          {data.metrics.map((metric) => (
            <article className="metric-card" key={metric.key}>
              <div className="metric-heading">
                <span>{metric.label}</span>
                <span className="metric-icon mint" aria-hidden="true">
                  ✓
                </span>
              </div>
              <div className="metric-value">{metric.value}</div>
              <p>Conteo de registros disponibles para esta cuenta.</p>
              <div className="metric-foot">
                <span className="status-dot good" />
                Actualizado desde el sistema
              </div>
            </article>
          ))}
        </section>
      ) : (
        <section className="panel"><EmptyState>No hay indicadores para los roles de esta cuenta.</EmptyState></section>
      )}

      {data.charts.length > 0 && (
        <section className="dashboard-chart-grid" aria-label="Gráficas">
          {data.charts.map((chart) => <ChartPanel chart={chart} key={chart.key} />)}
        </section>
      )}

      <section className="dashboard-list-grid">
        {(hasRole('researcher') || hasRole('coordinator') || hasRole('evaluator')) && (
          <article className="panel dashboard-list-panel">
            <PanelHeading eyebrow="PROPUESTAS" title="Propuestas recientes" />
            {data.proposals.length === 0 ? <EmptyState>No hay propuestas disponibles.</EmptyState> : (
              <ul className="dashboard-record-list">
                {data.proposals.map((proposal) => (
                  <li key={proposal.id}>
                    <strong>{proposal.title}</strong>
                    <span>Rev. {proposal.revision_number ?? '—'} · {formatStatus(proposal.revision_status ?? proposal.status)}</span>
                    <time>{formatDate(proposal.updated_at)}</time>
                  </li>
                ))}
              </ul>
            )}
          </article>
        )}

        {(hasRole('evaluator') || hasRole('coordinator')) && (
          <article className="panel dashboard-list-panel">
            <PanelHeading eyebrow="EVALUACIÓN" title={hasRole('coordinator') ? 'Asignaciones recientes' : 'Mis revisiones'} />
            {data.assignments.length === 0 ? <EmptyState>No hay revisiones asignadas disponibles.</EmptyState> : (
              <ul className="dashboard-record-list">
                {data.assignments.map((assignment) => (
                  <li key={assignment.id}>
                    <strong>{assignment.proposal_title ?? 'Propuesta asignada'}</strong>
                    <span>
                      Rev. {assignment.revision_number ?? '—'} · {formatStatus(assignment.status)}
                      {assignment.evaluator_name ? ` · ${assignment.evaluator_name}` : ''}
                    </span>
                    <time>{formatDate(assignment.assigned_at)}</time>
                  </li>
                ))}
              </ul>
            )}
          </article>
        )}

        {(hasRole('researcher') || hasRole('student') || hasRole('coordinator')) && (
          <article className="panel dashboard-list-panel">
            <PanelHeading eyebrow="SEGUIMIENTO" title={hasRole('student') && !hasRole('researcher') && !hasRole('coordinator') ? 'Mis proyectos' : 'Proyectos accesibles'} />
            {data.projects.length === 0 ? <EmptyState>No hay proyectos disponibles.</EmptyState> : (
              <ul className="dashboard-record-list dashboard-project-list">
                {data.projects.map((project) => {
                  const progress = project.tasks_count === 0
                    ? null
                    : Math.round((project.completed_tasks_count / project.tasks_count) * 100);
                  return (
                    <li key={project.id}>
                      <strong>{project.title}</strong>
                      <span>
                        {formatStatus(project.status)} · {project.completed_tasks_count}/{project.tasks_count} tareas completadas
                      </span>
                      {progress === null ? (
                        <small>Sin tareas registradas</small>
                      ) : (
                        <span className="dashboard-progress" aria-label={`Progreso: ${progress}%`}>
                          <span style={{ width: `${progress}%` }} />
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </article>
        )}

        {(hasRole('researcher') || hasRole('student') || hasRole('coordinator')) && (
          <article className="panel dashboard-list-panel">
            <PanelHeading eyebrow="TAREAS" title={hasRole('student') && !hasRole('researcher') && !hasRole('coordinator') ? 'Mis tareas pendientes' : 'Tareas pendientes'} />
            {data.tasks.length === 0 ? <EmptyState>No hay tareas pendientes.</EmptyState> : (
              <ul className="dashboard-record-list">
                {data.tasks.map((task) => (
                  <li key={task.id}>
                    <strong>{task.title}</strong>
                    <span>{task.project_title ?? 'Proyecto'} · {formatStatus(task.status)}</span>
                    <time>Entrega: {formatDate(task.due_date)}</time>
                  </li>
                ))}
              </ul>
            )}
          </article>
        )}

        {(hasRole('researcher') || hasRole('student') || hasRole('coordinator')) && (
          <article className="panel dashboard-list-panel">
            <PanelHeading eyebrow="CALENDARIO" title="Próximos hitos" />
            {data.milestones.length === 0 ? <EmptyState>No hay hitos próximos.</EmptyState> : (
              <ul className="dashboard-record-list">
                {data.milestones.map((milestone) => (
                  <li key={milestone.id}>
                    <strong>{milestone.title}</strong>
                    <span>{milestone.project_title}</span>
                    <time>{formatDate(milestone.target_date)}</time>
                  </li>
                ))}
              </ul>
            )}
          </article>
        )}

        {(hasRole('researcher') || hasRole('student') || hasRole('coordinator')) && (
          <article className="panel dashboard-list-panel">
            <PanelHeading eyebrow="EVIDENCIAS" title={hasRole('student') && !hasRole('researcher') && !hasRole('coordinator') ? 'Evidencias accesibles' : 'Evidencias recientes'} />
            {data.evidences.length === 0 ? <EmptyState>No hay evidencias accesibles.</EmptyState> : (
              <ul className="dashboard-record-list">
                {data.evidences.map((evidence) => (
                  <li key={evidence.id}>
                    <strong>{evidence.file_name}</strong>
                    <span>{evidence.project_title} · {formatStatus(evidence.classification)}</span>
                    <time>{formatDate(evidence.uploaded_at)}</time>
                  </li>
                ))}
              </ul>
            )}
          </article>
        )}

        {hasRole('admin') && (
          <>
            <article className="panel dashboard-list-panel">
              <PanelHeading eyebrow="ADMINISTRACIÓN" title="Usuarios registrados recientemente" />
              {data.users.length === 0 ? <EmptyState>No hay usuarios registrados.</EmptyState> : (
                <ul className="dashboard-record-list">
                  {data.users.map((account) => (
                    <li key={account.id}>
                      <strong>{account.name}</strong>
                      <span>{account.email} · {account.active ? 'Activo' : 'Inactivo'}</span>
                      <time>{formatDate(account.created_at)}</time>
                    </li>
                  ))}
                </ul>
              )}
            </article>
            <article className="panel dashboard-list-panel">
              <PanelHeading eyebrow="INSTITUCIONES" title="Instituciones registradas" />
              {data.institutions.length === 0 ? <EmptyState>No hay instituciones registradas.</EmptyState> : (
                <ul className="dashboard-record-list">
                  {data.institutions.map((institution) => (
                    <li key={institution.id}>
                      <strong>{institution.name}</strong>
                      <span>{institution.code} · {institution.is_active ? 'Activa' : 'Inactiva'}</span>
                      <time>{formatDate(institution.created_at)}</time>
                    </li>
                  ))}
                </ul>
              )}
            </article>
          </>
        )}

        {(hasRole('researcher') || hasRole('student') || hasRole('coordinator')) && (
          <article className="panel dashboard-list-panel">
            <PanelHeading eyebrow="ACTIVIDAD" title="Actividad reciente" />
            {data.activity.length === 0 ? <EmptyState>No hay actividad reciente disponible.</EmptyState> : (
              <ul className="dashboard-record-list">
                {data.activity.map((activity) => (
                  <li key={activity.id}>
                    <strong>{activity.task_title ?? 'Tarea'} · {activity.project_title ?? 'Proyecto'}</strong>
                    <span>{activity.actor_name ?? 'Usuario'} · {formatStatus(activity.action)}</span>
                    <time>{formatDate(activity.created_at)}</time>
                  </li>
                ))}
              </ul>
            )}
          </article>
        )}
      </section>
      <p className="dashboard-disclaimer">La información de este panel procede de registros disponibles para la sesión autenticada.</p>
    </div>
  );
}

function PanelHeading({ eyebrow, title }: { eyebrow: string; title: string }) {
  return (
    <div className="panel-header">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h2>{title}</h2>
      </div>
    </div>
  );
}
