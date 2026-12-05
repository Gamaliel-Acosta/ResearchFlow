import { Link } from 'react-router-dom';
import { useAuth } from '../context/useAuth';

const strategies = [
  { name: 'Zero-shot', accuracy: '81.82%', recall: '52.94%', hallucination: '18.18%', width: '81.82%' },
  { name: 'Few-shot', accuracy: '92.86%', recall: '76.47%', hallucination: '7.14%', width: '92.86%' },
  { name: 'Razonamiento estructurado', accuracy: '94.12%', recall: '94.12%', hallucination: '5.88%', width: '94.12%', recommended: true },
];

const reviewAreas = [
  {
    number: '01',
    title: 'Acceso y consistencia',
    description: 'Fuentes autorizadas, permisos por rol y coherencia entre requisitos.',
    tag: 'RBAC · IA',
  },
  {
    number: '02',
    title: 'Reglas del proyecto',
    description: 'Transiciones de estado, criterios de evaluación y evidencias de entregables.',
    tag: 'REGLAS · TRAZABILIDAD',
  },
  {
    number: '03',
    title: 'Calidad verificable',
    description: 'Métricas, límites y criterios de aceptación; conservar como TBD lo no definido.',
    tag: 'MÉTRICAS · TBD',
  },
  {
    number: '04',
    title: 'Gobernanza de IA',
    description: 'Citas, ausencia de fuentes, fallos externos, privacidad y registro de consultas.',
    tag: 'RAG · PRIVACIDAD',
  },
];

export default function Dashboard() {
  const { user, hasRole } = useAuth();

  const getPrimaryAction = () => {
    if (hasRole('admin')) {
      return { to: '/status', label: 'Administrar usuarios' };
    }
    if (hasRole('researcher')) {
      return { to: '/submit', label: 'Gestionar propuestas' };
    }
    if (hasRole('student')) {
      return { to: '/deliverables', label: 'Ver mis tareas y entregables' };
    }
    if (hasRole('evaluator')) {
      return { to: '/evaluate', label: 'Revisar evaluaciones' };
    }
    if (hasRole('coordinator')) {
      return { to: '/evaluate', label: 'Supervisar evaluaciones' };
    }
    return { to: '/ai-assistant', label: 'Consultar Asistente IA' };
  };

  const primaryAction = getPrimaryAction();

  return (
    <div className="dashboard">
      <section className="welcome-row">
        <div>
          <p className="eyebrow">PANEL DE CONTROL · {user?.roles?.join(', ').toUpperCase() || 'USUARIO'}</p>
          <h1>Hola, {user?.name || 'Investigador'}</h1>
          <p className="welcome-description">
            Plataforma universitaria ResearchFlow: calidad, trazabilidad y gestión segura de proyectos.
          </p>
        </div>
        <Link className="primary-button" to={primaryAction.to}>
          <span aria-hidden="true">+</span> {primaryAction.label}
        </Link>
      </section>

      <section className="metric-grid" aria-label="Resultados principales del documento">
        <article className="metric-card">
          <div className="metric-heading"><span>Base de referencia</span><span className="metric-icon mint">01</span></div>
          <div className="metric-value">17 <span>defectos</span></div>
          <p>Hallazgos de la auditoría manual de referencia</p>
          <div className="metric-foot"><span className="status-dot neutral" /> Base de evaluación documentada</div>
        </article>
        <article className="metric-card">
          <div className="metric-heading"><span>Precisión · estructurado</span><span className="metric-icon violet">✓</span></div>
          <div className="metric-value">94.12<span>%</span></div>
          <p>La estrategia recomendada en el análisis</p>
          <div className="metric-foot"><span className="status-dot good" /> Mejor resultado comparado</div>
        </article>
        <article className="metric-card">
          <div className="metric-heading"><span>Recall · estructurado</span><span className="metric-icon blue">↗</span></div>
          <div className="metric-value">94.12<span>%</span></div>
          <p>16 de los 17 defectos de referencia detectados</p>
          <div className="metric-foot"><span className="status-dot good" /> 1 defecto no detectado</div>
        </article>
        <article className="metric-card">
          <div className="metric-heading"><span>Tasa de alucinación</span><span className="metric-icon amber">!</span></div>
          <div className="metric-value">5.88<span>%</span></div>
          <p>Un hallazgo sin respaldo suficiente en la evaluación</p>
          <div className="metric-foot"><span className="status-dot caution" /> Validar con revisión humana</div>
        </article>
      </section>

      <section className="content-grid">
        <article className="panel strategy-panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">COMPARATIVA</p>
              <h2>Estrategias de auditoría</h2>
            </div>
            <span className="panel-caption">Resultados del documento</span>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Estrategia</th><th>Precisión</th><th>Recall</th><th>Alucinación</th></tr>
              </thead>
              <tbody>
                {strategies.map((strategy) => (
                  <tr key={strategy.name} className={strategy.recommended ? 'recommended-row' : ''}>
                    <td>
                      <div className="strategy-name">{strategy.name}</div>
                      {strategy.recommended && <span className="recommended-label">RECOMENDADA</span>}
                    </td>
                    <td>
                      <div className="score-cell"><span>{strategy.accuracy}</span><span className="score-track"><span style={{ width: strategy.width }} /></span></div>
                    </td>
                    <td>{strategy.recall}</td>
                    <td className={strategy.recommended ? 'low-rate' : ''}>{strategy.hallucination}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="panel-footnote">Resultados demostrativos frente a la auditoría manual; requieren revisión humana y no representan una ejecución en vivo.</p>
        </article>

        <article className="panel attention-panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">PRINCIPIO DE CONTROL</p>
              <h2>Auditoría responsable</h2>
            </div>
            <span className="shield-icon" aria-hidden="true">✓</span>
          </div>
          <p className="attention-copy">La IA propone hallazgos y correcciones; el equipo valida los cambios, las decisiones de privacidad y los valores pendientes.</p>
          <div className="attention-list">
            <div><span>01</span><p><strong>Usar evidencia</strong>Todo hallazgo debe apuntar a una fuente autorizada.</p></div>
            <div><span>02</span><p><strong>No inventar valores</strong>Conservar <code>[TBD]</code> cuando el documento no define un dato.</p></div>
            <div><span>03</span><p><strong>Validar antes de aprobar</strong>Priorizar contradicciones, seguridad y gobernanza de IA.</p></div>
          </div>
        </article>
      </section>

      <section className="panel areas-panel">
        <div className="panel-header">
          <div>
            <p className="eyebrow">ALCANCE DEL ANÁLISIS</p>
            <h2>Áreas clave de revisión</h2>
          </div>
          <Link className="text-link" to="/ai-assistant">Consultar asistente <span aria-hidden="true">→</span></Link>
        </div>
        <div className="area-grid">
          {reviewAreas.map((area) => (
            <article className="area-card" key={area.number}>
              <span className="area-number">{area.number}</span>
              <h3>{area.title}</h3>
              <p>{area.description}</p>
              <span className="area-tag">{area.tag}</span>
            </article>
          ))}
        </div>
      </section>
      <p className="dashboard-disclaimer">Resumen basado en “Automated Software Requirements Auditing with LLM”. Las cifras reflejan una evaluación demostrativa documentada, no datos actualizados en tiempo real.</p>
    </div>
  );
}
