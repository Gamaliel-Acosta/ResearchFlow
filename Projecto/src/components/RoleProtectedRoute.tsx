import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/useAuth';
import type { RoleCode } from '../types/auth';
import Forbidden from './Forbidden';

interface RoleProtectedRouteProps {
  allowedRoles?: RoleCode[];
  children?: React.ReactNode;
}

export default function RoleProtectedRoute({
  allowedRoles,
  children,
}: RoleProtectedRouteProps) {
  const { user, loading, hasAnyRole } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="login-loading">
        <div className="login-spinner" />
        <p>Verificando permisos de acceso...</p>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (allowedRoles && allowedRoles.length > 0 && !hasAnyRole(allowedRoles)) {
    return <Forbidden allowedRoles={allowedRoles} userRoles={user.roles} />;
  }

  return children ? <>{children}</> : <Outlet />;
}
