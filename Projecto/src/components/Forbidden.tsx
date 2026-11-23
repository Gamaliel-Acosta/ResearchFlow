import { Link } from 'react-router-dom';
import type { RoleCode } from '../types/auth';
import './Forbidden.css';

interface ForbiddenProps {
  allowedRoles?: RoleCode[];
  userRoles?: RoleCode[];
}

const roleNames: Record<RoleCode, string> = {
  researcher: 'Investigador principal',
  student: 'Estudiante',
  evaluator: 'Evaluador',
  coordinator: 'Coordinador',
  admin: 'Administrador',
};

export default function Forbidden({ allowedRoles = [], userRoles = [] }: ForbiddenProps) {
  const allowedText = allowedRoles.map((r) => roleNames[r] || r).join(', ');
  const userText = userRoles.length
    ? userRoles.map((r) => roleNames[r] || r).join(', ')
    : 'Sin rol asignado';

  return (
    <div className="forbidden-container">
      <div className="forbidden-card" role="alert">
        <div className="forbidden-icon-wrapper">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
            <path d="M7 11V7a5 5 0 0 1 10 0v4" />
          </svg>
        </div>

        <span className="forbidden-badge">SEGURIDAD RBAC · ERROR 403</span>
        <h2>Acceso Restringido</h2>
        <p className="forbidden-lead">
          No cuentas con los permisos requeridos para ingresar a este módulo.
        </p>

        <div className="forbidden-details">
          <div className="forbidden-detail-row">
            <span className="detail-label">Tu rol actual:</span>
            <span className="detail-value current-role">{userText}</span>
          </div>
          {allowedRoles.length > 0 && (
            <div className="forbidden-detail-row">
              <span className="detail-label">Roles autorizados:</span>
              <span className="detail-value allowed-roles">{allowedText}</span>
            </div>
          )}
        </div>

        <p className="forbidden-help">
          Si consideras que deberías tener acceso a esta sección para tus actividades de
          investigación o evaluación, ponte en contacto con tu coordinador académico o el
          administrador del sistema.
        </p>

        <div className="forbidden-actions">
          <Link to="/" className="forbidden-button primary">
            ← Volver al Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
