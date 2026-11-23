import {
  BrowserRouter,
  NavLink,
  Navigate,
  Outlet,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router-dom';

import { useState } from 'react';
import { useAuth } from './context/useAuth';
import RoleProtectedRoute from './components/RoleProtectedRoute';
import type { RoleCode } from './types/auth';

import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import ProposalSubmission from './pages/ProposalSubmission';
import ProposalEvaluation from './pages/ProposalEvaluation';
import MilestoneDeliverables from './pages/MilestoneDeliverables';
import AIAssistant from './pages/AIAssistant';
import StatusManagement from './pages/StatusManagement';
import DemoModeBanner from './components/DemoModeBanner';

import './App.css';

type IconName =
  | 'dashboard'
  | 'submit'
  | 'evaluate'
  | 'deliverables'
  | 'assistant'
  | 'status';

interface NavItem {
  to: string;
  label: string;
  icon: IconName;
  end?: boolean;
  allowedRoles?: RoleCode[];
}

const navigation: NavItem[] = [
  { to: '/', label: 'Dashboard', icon: 'dashboard', end: true },
  {
    to: '/submit',
    label: 'Propuestas',
    icon: 'submit',
    allowedRoles: ['researcher', 'coordinator'],
  },
  {
    to: '/evaluate',
    label: 'Evaluación',
    icon: 'evaluate',
    allowedRoles: ['evaluator', 'coordinator'],
  },
  {
    to: '/deliverables',
    label: 'Entregables e Hitos',
    icon: 'deliverables',
    allowedRoles: ['researcher', 'student', 'coordinator'],
  },
  { to: '/ai-assistant', label: 'Asistente IA', icon: 'assistant' },
  {
    to: '/status',
    label: 'Gestión de usuarios',
    icon: 'status',
    allowedRoles: ['admin'],
  },
];

const iconPaths: Record<IconName, string> = {
  dashboard: 'M3 3h8v8H3z M14 3h7v5h-7z M14 11h7v10h-7z M3 14h8v7H3z',
  submit: 'M12 16V4m0 0L7 9m5-5 5 5M4 14v5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5',
  evaluate: 'M9 11l2 2 4-4m5 3a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z',
  deliverables: 'M4 5h16v15H4zM8 3v4m8-4v4M4 10h16m-11 4h2m3 0h2m-7 3h2',
  assistant:
    'M12 3a8 8 0 0 0-8 8v5a3 3 0 0 0 3 3h1v-6H7a2 2 0 0 0-2 2v-4a7 7 0 0 1 14 0v4a2 2 0 0 0-2-2h-1v6h1a3 3 0 0 0 3-3v-5a8 8 0 0 0-8-8Z',
  status: 'M4 6h16M4 12h16M4 18h16m-13-2 2 2 4-4m4-6 2 2 4-4',
};

function Icon({ name }: { name: IconName }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={iconPaths[name]} />
    </svg>
  );
}

// Obtiene las iniciales del nombre del usuario.
function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('');
}

// Convierte el código del rol en un nombre legible.
function getRoleLabel(roles: string[]): string {
  const roleLabels: Record<string, string> = {
    researcher: 'Investigador',
    student: 'Estudiante',
    coordinator: 'Coordinador',
    evaluator: 'Evaluador',
    admin: 'Administrador',
  };

  if (!roles.length) {
    return 'Sin rol asignado';
  }

  return roles.map((role) => roleLabels[role] ?? role).join(', ');
}

// Protección de las rutas privadas.
function ProtectedRoute() {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="login-loading">
        <div className="login-spinner" />
        <p>Comprobando sesión...</p>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return <Outlet />;
}

// Estructura principal de ResearchFlow con filtrado de navegación RBAC.
function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState('');

  const handleLogout = async () => {
    if (loggingOut) return;

    setLoggingOut(true);
    setLogoutError('');

    try {
      await logout();
      navigate('/login', { replace: true });
    } catch {
      setLogoutError(
        'No fue posible cerrar la sesión. Inténtalo nuevamente.',
      );
    } finally {
      setLoggingOut(false);
    }
  };

  const userName = user?.name ?? 'Usuario';
  const userInitials = getInitials(userName) || 'U';
  const userRole = getRoleLabel(user?.roles ?? []);

  // Filtrado de navegación con base en los roles del usuario autenticado
  const visibleNavigation = navigation.filter((item) => {
    if (!item.allowedRoles || item.allowedRoles.length === 0) return true;
    return user?.roles?.some((role) =>
      item.allowedRoles!.includes(role as RoleCode),
    );
  });

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <NavLink to="/" className="brand" aria-label="Ir al dashboard">
          <span className="brand-mark">
            <Icon name="dashboard" />
          </span>

          <span className="brand-copy">
            <strong>ResearchFlow</strong>
            <small>Gestión de proyectos</small>
          </span>
        </NavLink>

        <div className="sidebar-label">ESPACIO DE TRABAJO</div>

        <nav className="side-navigation" aria-label="Navegación principal">
          {visibleNavigation.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `nav-link${isActive ? ' active' : ''}`
              }
            >
              <Icon name={item.icon} />
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-note">
          <span className="note-indicator" />
          <strong>Control con evidencia</strong>
          <p>
            Los hallazgos requieren validación del equipo antes de aprobar
            cambios.
          </p>
        </div>

        <div className="sidebar-footer">
          Plataforma universitaria de investigación
        </div>
      </aside>

      <div className="workspace">
        <DemoModeBanner />
        <header className="topbar">
          <div className="breadcrumb">
            <span>Espacio de trabajo</span>
            <span className="breadcrumb-divider">/</span>
            <strong>Gestión de proyectos</strong>
          </div>

          <div className="topbar-actions">
            <span className="review-badge">
              <span />
              Revisión humana requerida
            </span>

            <div className="user-profile">
              <span className="user-avatar" aria-hidden="true">
                {userInitials}
              </span>

              <div className="user-profile-info">
                <strong title={userName}>{userName}</strong>
                <span title={userRole}>{userRole}</span>
              </div>

              <button
                type="button"
                className="logout-button"
                onClick={handleLogout}
                disabled={loggingOut}
                title="Cerrar sesión"
                aria-label="Cerrar sesión"
              >
                {loggingOut ? (
                  <span className="logout-loading" />
                ) : (
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M10 17l5-5-5-5" />
                    <path d="M15 12H3" />
                    <path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6" />
                  </svg>
                )}
                <span>{loggingOut ? 'Saliendo...' : 'Salir'}</span>
              </button>
            </div>
          </div>
        </header>

        {logoutError && (
          <div className="logout-error" role="alert">
            {logoutError}
          </div>
        )}

        <main className="main-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login />} />

        <Route element={<ProtectedRoute />}>
          <Route element={<AppLayout />}>
            <Route index element={<Dashboard />} />
            <Route
              path="/submit"
              element={
                <RoleProtectedRoute allowedRoles={['researcher', 'coordinator']}>
                  <ProposalSubmission />
                </RoleProtectedRoute>
              }
            />
            <Route
              path="/evaluate"
              element={
                <RoleProtectedRoute allowedRoles={['evaluator', 'coordinator']}>
                  <ProposalEvaluation />
                </RoleProtectedRoute>
              }
            />
            <Route
              path="/deliverables"
              element={
                <RoleProtectedRoute
                  allowedRoles={['researcher', 'student', 'coordinator']}
                >
                  <MilestoneDeliverables />
                </RoleProtectedRoute>
              }
            />
            <Route path="/ai-assistant" element={<AIAssistant />} />
            <Route
              path="/status"
              element={
                <RoleProtectedRoute allowedRoles={['admin']}>
                  <StatusManagement />
                </RoleProtectedRoute>
              }
            />
          </Route>
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
