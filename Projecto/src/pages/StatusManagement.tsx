import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from 'react';
import axios from 'axios';
import { userManagementService } from '../services/userManagement';
import type {
  CreateUserData,
  ManagedUser,
  RoleCode,
} from '../services/userManagement';
import './StatusManagement.css';

type StatusFilter = 'all' | 'active' | 'inactive';
type CreateUserForm = CreateUserData & { passwordConfirmation: string };
type CreateUserErrors = Partial<
  Record<keyof CreateUserForm | 'roles', string>
>;

const roleOptions: { code: RoleCode; label: string }[] = [
  { code: 'researcher', label: 'Investigador' },
  { code: 'student', label: 'Estudiante' },
  { code: 'evaluator', label: 'Evaluador' },
  { code: 'coordinator', label: 'Coordinador' },
  { code: 'admin', label: 'Administrador' },
];

const initialCreateUserForm: CreateUserForm = {
  name: '',
  email: '',
  password: '',
  passwordConfirmation: '',
  roles: [],
};

export default function StatusManagement() {
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatingUserId, setUpdatingUserId] = useState<string | null>(null);
  const [creatingUser, setCreatingUser] = useState(false);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [createUserForm, setCreateUserForm] =
    useState<CreateUserForm>(initialCreateUserForm);
  const [createUserErrors, setCreateUserErrors] =
    useState<CreateUserErrors>({});
  const [selectedRoleUser, setSelectedRoleUser] =
    useState<ManagedUser | null>(null);
  const [selectedRoles, setSelectedRoles] = useState<RoleCode[]>([]);
  const [savingRolesUserId, setSavingRolesUserId] = useState<string | null>(
    null,
  );
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadUsers = useCallback(async () => {
    try {
      setLoading(true);
      setError('');

      const data = await userManagementService.getUsers();
      setUsers(data);
    } catch (err) {
      if (axios.isAxiosError(err)) {
        if (err.response?.status === 401) {
          setError('Tu sesión ha expirado. Inicia sesión nuevamente.');
        } else if (err.response?.status === 403) {
          setError('No tienes permisos para administrar usuarios.');
        } else {
          setError(
            err.response?.data?.message ||
              'No fue posible cargar los usuarios.',
          );
        }
      } else {
        setError('Ocurrió un error inesperado al cargar los usuarios.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;

    userManagementService
      .getUsers()
      .then((data) => {
        if (active) {
          setUsers(data);
        }
      })
      .catch((err) => {
        if (!active) return;
        if (axios.isAxiosError(err)) {
          if (err.response?.status === 401) {
            setError('Tu sesión ha expirado. Inicia sesión nuevamente.');
          } else if (err.response?.status === 403) {
            setError('No tienes permisos para administrar usuarios.');
          } else {
            setError(
              err.response?.data?.message ||
                'No fue posible cargar los usuarios.',
            );
          }
        } else {
          setError('Ocurrió un error inesperado al cargar los usuarios.');
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  const filteredUsers = useMemo(() => {
    return users.filter((user) => {
      const matchesSearch =
        user.name.toLowerCase().includes(search.toLowerCase()) ||
        user.email.toLowerCase().includes(search.toLowerCase());

      const matchesStatus =
        filter === 'all' ||
        (filter === 'active' && user.active) ||
        (filter === 'inactive' && !user.active);

      return matchesSearch && matchesStatus;
    });
  }, [users, search, filter]);

  const activeCount = users.filter((user) => user.active).length;
  const inactiveCount = users.length - activeCount;

  const validateCreateUser = (): boolean => {
    const errors: CreateUserErrors = {};
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!createUserForm.name.trim()) {
      errors.name = 'El nombre es obligatorio.';
    }

    if (!emailPattern.test(createUserForm.email)) {
      errors.email = 'Ingresa un correo electrónico válido.';
    }

    if (createUserForm.password.length < 12) {
      errors.password = 'La contraseña debe tener al menos 12 caracteres.';
    }

    if (
      createUserForm.password !== createUserForm.passwordConfirmation
    ) {
      errors.passwordConfirmation = 'Las contraseñas no coinciden.';
    }

    if (createUserForm.roles.length === 0) {
      errors.roles = 'Selecciona al menos un rol.';
    }

    setCreateUserErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleCreateUser = async (
    event: FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();

    if (!validateCreateUser()) return;

    try {
      setCreatingUser(true);
      setError('');
      setSuccess('');

      const data: CreateUserData = {
        name: createUserForm.name,
        email: createUserForm.email,
        password: createUserForm.password,
        roles: createUserForm.roles,
      };
      const response = await userManagementService.createUser(data);

      setUsers((currentUsers) => [...currentUsers, response.user]);
      setCreateUserForm(initialCreateUserForm);
      setCreateUserErrors({});
      setShowCreateForm(false);
      setSuccess(response.message);
    } catch (err) {
      if (axios.isAxiosError(err)) {
        const validationErrors = err.response?.data?.errors as
          | Record<string, string[]>
          | undefined;

        if (validationErrors) {
          setCreateUserErrors(
            Object.fromEntries(
              Object.entries(validationErrors).map(([field, messages]) => [
                field,
                messages[0],
              ]),
            ) as CreateUserErrors,
          );
        }

        setError(
          err.response?.data?.message ||
            'No fue posible crear el usuario.',
        );
      } else {
        setError('Ocurrió un error inesperado al crear el usuario.');
      }
    } finally {
      setCreatingUser(false);
    }
  };

  const toggleCreateUserRole = (role: RoleCode) => {
    setCreateUserForm((currentForm) => ({
      ...currentForm,
      roles: currentForm.roles.includes(role)
        ? currentForm.roles.filter((currentRole) => currentRole !== role)
        : [...currentForm.roles, role],
    }));
    setCreateUserErrors((currentErrors) => ({
      ...currentErrors,
      roles: undefined,
    }));
  };

  const getRoleLabel = (role: RoleCode): string => {
    return roleOptions.find((option) => option.code === role)?.label || role;
  };

  const openRoleEditor = (user: ManagedUser) => {
    setSelectedRoleUser(user);
    setSelectedRoles(user.roles);
    setError('');
    setSuccess('');
  };

  const toggleSelectedRole = (role: RoleCode) => {
    setSelectedRoles((currentRoles) =>
      currentRoles.includes(role)
        ? currentRoles.filter((currentRole) => currentRole !== role)
        : [...currentRoles, role],
    );
  };

  const handleRoleUpdate = async () => {
    if (!selectedRoleUser || selectedRoles.length === 0) {
      setError('Selecciona al menos un rol.');
      return;
    }

    const confirmed = window.confirm(
      `¿Estás seguro de actualizar los roles de ${selectedRoleUser.name}?` +
        '\n\nSus sesiones actuales serán revocadas si los roles cambian.',
    );

    if (!confirmed) return;

    try {
      setSavingRolesUserId(selectedRoleUser.id);
      setError('');
      setSuccess('');

      const response = await userManagementService.updateRoles(
        selectedRoleUser.id,
        selectedRoles,
      );

      setUsers((currentUsers) =>
        currentUsers.map((currentUser) =>
          currentUser.id === selectedRoleUser.id
            ? { ...currentUser, roles: response.user.roles }
            : currentUser,
        ),
      );
      setSelectedRoleUser(null);
      setSuccess(response.message);
    } catch (err) {
      if (axios.isAxiosError(err)) {
        setError(
          err.response?.data?.message ||
            'No fue posible actualizar los roles del usuario.',
        );
      } else {
        setError('Ocurrió un error inesperado al actualizar los roles.');
      }
    } finally {
      setSavingRolesUserId(null);
    }
  };

  const handleStatusChange = async (user: ManagedUser) => {
    const newStatus = !user.active;

    const action = newStatus ? 'activar' : 'desactivar';

    const confirmed = window.confirm(
      `¿Estás seguro de que deseas ${action} la cuenta de ${user.name}?` +
        (!newStatus
          ? '\n\nEl usuario perderá el acceso y sus sesiones actuales serán revocadas.'
          : '\n\nEl usuario podrá iniciar sesión nuevamente.'),
    );

    if (!confirmed) return;

    try {
      setUpdatingUserId(user.id);
      setError('');
      setSuccess('');

      const response = await userManagementService.updateStatus(
        user.id,
        newStatus,
      );

      setUsers((currentUsers) =>
        currentUsers.map((currentUser) =>
          currentUser.id === user.id
            ? { ...currentUser, active: response.user.active }
            : currentUser,
        ),
      );

      setSuccess(response.message);
    } catch (err) {
      if (axios.isAxiosError(err)) {
        setError(
          err.response?.data?.message ||
            'No fue posible actualizar el estado del usuario.',
        );
      } else {
        setError('Ocurrió un error inesperado al actualizar el usuario.');
      }
    } finally {
      setUpdatingUserId(null);
    }
  };

  return (
    <main className="status-management">
      <header className="status-header">
        <div>
          <span className="status-eyebrow">ADMINISTRACIÓN</span>
          <h1>Gestión de usuarios</h1>
          <p>
            Consulta las cuentas registradas y administra su acceso al
            sistema.
          </p>
        </div>

        <div className="status-header-actions">
          <button
            className="status-create-button"
            onClick={() => setShowCreateForm((current) => !current)}
            disabled={loading || updatingUserId !== null || creatingUser}
          >
            {showCreateForm ? 'Cerrar formulario' : 'Crear usuario'}
          </button>
          <button
            className="status-refresh-button"
            onClick={() => void loadUsers()}
            disabled={loading || updatingUserId !== null || creatingUser}
          >
            ↻ Actualizar
          </button>
        </div>
      </header>

      {showCreateForm && (
        <section className="status-create-section">
          <div className="status-section-heading">
            <div>
              <h2>Crear usuario</h2>
              <p>Registra una cuenta activa con uno o varios roles.</p>
            </div>
          </div>

          <form className="status-create-form" onSubmit={handleCreateUser}>
            <label>
              Nombre completo
              <input
                type="text"
                value={createUserForm.name}
                onChange={(event) =>
                  setCreateUserForm((current) => ({
                    ...current,
                    name: event.target.value,
                  }))
                }
                disabled={creatingUser}
              />
              {createUserErrors.name && (
                <span className="status-field-error">
                  {createUserErrors.name}
                </span>
              )}
            </label>

            <label>
              Correo electrónico
              <input
                type="email"
                value={createUserForm.email}
                onChange={(event) =>
                  setCreateUserForm((current) => ({
                    ...current,
                    email: event.target.value,
                  }))
                }
                disabled={creatingUser}
              />
              {createUserErrors.email && (
                <span className="status-field-error">
                  {createUserErrors.email}
                </span>
              )}
            </label>

            <label>
              Contraseña
              <input
                type="password"
                value={createUserForm.password}
                onChange={(event) =>
                  setCreateUserForm((current) => ({
                    ...current,
                    password: event.target.value,
                  }))
                }
                disabled={creatingUser}
              />
              {createUserErrors.password && (
                <span className="status-field-error">
                  {createUserErrors.password}
                </span>
              )}
            </label>

            <label>
              Confirmar contraseña
              <input
                type="password"
                value={createUserForm.passwordConfirmation}
                onChange={(event) =>
                  setCreateUserForm((current) => ({
                    ...current,
                    passwordConfirmation: event.target.value,
                  }))
                }
                disabled={creatingUser}
              />
              {createUserErrors.passwordConfirmation && (
                <span className="status-field-error">
                  {createUserErrors.passwordConfirmation}
                </span>
              )}
            </label>

            <fieldset className="status-role-fieldset">
              <legend>Roles</legend>
              <div className="status-role-options">
                {roleOptions.map((role) => (
                  <label key={role.code} className="status-role-option">
                    <input
                      type="checkbox"
                      checked={createUserForm.roles.includes(role.code)}
                      onChange={() => toggleCreateUserRole(role.code)}
                      disabled={creatingUser}
                    />
                    {role.label}
                  </label>
                ))}
              </div>
              {createUserErrors.roles && (
                <span className="status-field-error">
                  {createUserErrors.roles}
                </span>
              )}
            </fieldset>

            <div className="status-create-actions">
              <button
                type="button"
                className="status-cancel-button"
                onClick={() => setShowCreateForm(false)}
                disabled={creatingUser}
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="status-create-button"
                disabled={creatingUser}
              >
                {creatingUser ? 'Creando...' : 'Guardar usuario'}
              </button>
            </div>
          </form>
        </section>
      )}

      {selectedRoleUser && (
        <section className="status-role-management">
          <div className="status-section-heading">
            <div>
              <h2>Administrar roles</h2>
              <p>Selecciona los roles de {selectedRoleUser.name}.</p>
            </div>
            <button
              className="status-cancel-button"
              onClick={() => setSelectedRoleUser(null)}
              disabled={savingRolesUserId !== null}
            >
              Cancelar
            </button>
          </div>

          <div className="status-role-options">
            {roleOptions.map((role) => (
              <label key={role.code} className="status-role-option">
                <input
                  type="checkbox"
                  checked={selectedRoles.includes(role.code)}
                  onChange={() => toggleSelectedRole(role.code)}
                  disabled={savingRolesUserId !== null}
                />
                {role.label}
              </label>
            ))}
          </div>
          {selectedRoles.length === 0 && (
            <p className="status-field-error">
              Debes conservar al menos un rol.
            </p>
          )}
          <div className="status-create-actions">
            <button
              className="status-create-button"
              onClick={() => void handleRoleUpdate()}
              disabled={savingRolesUserId !== null || selectedRoles.length === 0}
            >
              {savingRolesUserId !== null
                ? 'Guardando...'
                : 'Guardar roles'}
            </button>
          </div>
        </section>
      )}

      <section className="status-summary">
        <article className="status-summary-card">
          <span>Total de usuarios</span>
          <strong>{users.length}</strong>
          <small>Cuentas registradas</small>
        </article>

        <article className="status-summary-card">
          <span>Usuarios activos</span>
          <strong className="status-number-active">{activeCount}</strong>
          <small>Con acceso habilitado</small>
        </article>

        <article className="status-summary-card">
          <span>Usuarios inactivos</span>
          <strong className="status-number-inactive">
            {inactiveCount}
          </strong>
          <small>Con acceso deshabilitado</small>
        </article>
      </section>

      {error && (
        <div className="status-alert status-alert-error" role="alert">
          {error}
          <button onClick={() => setError('')} aria-label="Cerrar mensaje">
            ×
          </button>
        </div>
      )}

      {success && (
        <div className="status-alert status-alert-success" role="status">
          {success}
          <button
            onClick={() => setSuccess('')}
            aria-label="Cerrar mensaje"
          >
            ×
          </button>
        </div>
      )}

      <section className="status-users-section">
        <div className="status-section-heading">
          <div>
            <h2>Cuentas registradas</h2>
            <p>Administra el acceso de los usuarios al sistema.</p>
          </div>

          <span className="status-results-count">
            {filteredUsers.length} resultados
          </span>
        </div>

        <div className="status-toolbar">
          <div className="status-search">
            <span>⌕</span>
            <input
              type="search"
              placeholder="Buscar por nombre o correo..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>

          <select
            className="status-filter"
            value={filter}
            onChange={(event) =>
              setFilter(event.target.value as StatusFilter)
            }
            aria-label="Filtrar usuarios por estado"
          >
            <option value="all">Todos los usuarios</option>
            <option value="active">Activos</option>
            <option value="inactive">Inactivos</option>
          </select>
        </div>

        {loading ? (
          <div className="status-loading">
            <span className="status-spinner" />
            <p>Cargando usuarios...</p>
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="status-empty">
            <span>⌕</span>
            <h3>No se encontraron usuarios</h3>
            <p>
              No hay cuentas que coincidan con los criterios de búsqueda.
            </p>
          </div>
        ) : (
          <div className="status-table-container">
            <table className="status-table">
              <thead>
                <tr>
                  <th>Usuario</th>
                  <th>Roles</th>
                  <th>Estado</th>
                  <th>Acciones</th>
                </tr>
              </thead>

              <tbody>
                {filteredUsers.map((user) => {
                  const isUpdating = updatingUserId === user.id;

                  return (
                    <tr key={user.id}>
                      <td>
                        <div className="status-user-info">
                          <div className="status-avatar">
                            {user.name.charAt(0).toUpperCase()}
                          </div>

                          <div>
                            <strong>{user.name}</strong>
                            <span>{user.email}</span>
                          </div>
                        </div>
                      </td>

                      <td>
                        <div className="status-roles">
                          {user.roles.map((role) => (
                            <span className="status-role-tag" key={role}>
                              {getRoleLabel(role)}
                            </span>
                          ))}
                        </div>
                      </td>

                      <td>
                        <span
                          className={`status-badge ${
                            user.active
                              ? 'status-badge-active'
                              : 'status-badge-inactive'
                          }`}
                        >
                          <span className="status-badge-dot" />
                          {user.active ? 'Activo' : 'Inactivo'}
                        </span>
                      </td>

                      <td>
                        <div className="status-row-actions">
                          <button
                            className="status-role-button"
                            onClick={() => openRoleEditor(user)}
                            disabled={
                              updatingUserId !== null ||
                              savingRolesUserId !== null ||
                              loading
                            }
                          >
                            Administrar roles
                          </button>
                          <button
                            className={`status-action-button ${
                              user.active
                                ? 'status-deactivate-button'
                                : 'status-activate-button'
                            }`}
                            onClick={() => void handleStatusChange(user)}
                            disabled={
                              updatingUserId !== null ||
                              savingRolesUserId !== null ||
                              loading
                            }
                          >
                            {isUpdating
                              ? 'Actualizando...'
                              : user.active
                                ? 'Desactivar'
                                : 'Activar'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
