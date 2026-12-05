import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from 'react';
import axios from 'axios';
import { userManagementService } from '../services/userManagement';
import {
  getActiveCoordinators,
  institutionManagementService,
  type CoordinatorInstitution,
  type Institution,
} from '../services/institutionManagement';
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
  const [institutions, setInstitutions] = useState<Institution[]>([]);
  const [loadingInstitutions, setLoadingInstitutions] = useState(true);
  const [savingInstitutionId, setSavingInstitutionId] = useState<string | null>(null);
  const [institutionForm, setInstitutionForm] = useState({ name: '', code: '' });
  const [creatingInstitution, setCreatingInstitution] = useState(false);
  const [selectedCoordinatorId, setSelectedCoordinatorId] = useState('');
  const [coordinatorAssignments, setCoordinatorAssignments] = useState<
    CoordinatorInstitution[]
  >([]);
  const [loadingCoordinatorAssignments, setLoadingCoordinatorAssignments] =
    useState(false);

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

  const loadInstitutions = useCallback(async () => {
    try {
      setLoadingInstitutions(true);
      setError('');
      setInstitutions(await institutionManagementService.getInstitutions());
    } catch (err) {
      setError(
        axios.isAxiosError(err)
          ? err.response?.data?.message || 'No fue posible cargar las instituciones.'
          : 'Ocurrió un error inesperado al cargar las instituciones.',
      );
    } finally {
      setLoadingInstitutions(false);
    }
  }, []);

  const loadCoordinatorAssignments = useCallback(async (coordinatorId: string) => {
    try {
      setLoadingCoordinatorAssignments(true);
      setError('');
      setCoordinatorAssignments(
        await institutionManagementService.getCoordinatorInstitutions(coordinatorId),
      );
    } catch (err) {
      setError(
        axios.isAxiosError(err)
          ? err.response?.data?.message ||
              'No fue posible consultar las designaciones del coordinador.'
          : 'Ocurrió un error inesperado al consultar las designaciones.',
      );
    } finally {
      setLoadingCoordinatorAssignments(false);
    }
  }, []);

  useEffect(() => {
    let active = true;

    const initialize = async () => {
      await Promise.resolve();
      if (active) {
        await loadUsers();
      }
    };

    void initialize();

    return () => {
      active = false;
    };
  }, [loadUsers]);

  useEffect(() => {
    let active = true;
    const initialize = async () => {
      await Promise.resolve();
      if (active) {
        await loadInstitutions();
      }
    };

    void initialize();
    return () => {
      active = false;
    };
  }, [loadInstitutions]);

  const activeCoordinators = useMemo(() => getActiveCoordinators(users), [users]);
  const effectiveCoordinatorId = activeCoordinators.some(
    (coordinator) => coordinator.id === selectedCoordinatorId,
  )
    ? selectedCoordinatorId
    : activeCoordinators[0]?.id || '';
  const selectedCoordinatorAssignments = coordinatorAssignments.filter(
    (assignment) => assignment.coordinator_id === effectiveCoordinatorId,
  );

  useEffect(() => {
    if (!effectiveCoordinatorId) return;

    let active = true;
    const load = async () => {
      await Promise.resolve();
      if (active) {
        await loadCoordinatorAssignments(effectiveCoordinatorId);
      }
    };

    void load();
    return () => {
      active = false;
    };
  }, [effectiveCoordinatorId, loadCoordinatorAssignments]);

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

  const handleCreateInstitution = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = institutionForm.name.trim();
    const code = institutionForm.code.trim();
    if (!name || !code) {
      setError('El nombre y el código de la institución son obligatorios.');
      return;
    }

    try {
      setCreatingInstitution(true);
      setError('');
      setSuccess('');
      const institution = await institutionManagementService.createInstitution({
        name,
        code,
        is_active: true,
      });
      setInstitutions((current) =>
        [...current, institution].sort((first, second) =>
          first.name.localeCompare(second.name),
        ),
      );
      setInstitutionForm({ name: '', code: '' });
      setSuccess('Institución creada correctamente.');
    } catch (err) {
      setError(
        axios.isAxiosError(err)
          ? err.response?.data?.message || 'No fue posible crear la institución.'
          : 'Ocurrió un error inesperado al crear la institución.',
      );
    } finally {
      setCreatingInstitution(false);
    }
  };

  const handleInstitutionStatusChange = async (institution: Institution) => {
    try {
      setSavingInstitutionId(institution.id);
      setError('');
      setSuccess('');
      const updated = await institutionManagementService.updateInstitution(
        institution.id,
        { is_active: !institution.is_active },
      );
      setInstitutions((current) =>
        current.map((item) => (item.id === updated.id ? updated : item)),
      );
      setSuccess(
        updated.is_active
          ? 'Institución activada correctamente.'
          : 'Institución desactivada correctamente.',
      );
    } catch (err) {
      setError(
        axios.isAxiosError(err)
          ? err.response?.data?.message || 'No fue posible actualizar la institución.'
          : 'Ocurrió un error inesperado al actualizar la institución.',
      );
    } finally {
      setSavingInstitutionId(null);
    }
  };

  const handleAssignCoordinator = async (institution: Institution) => {
    if (!effectiveCoordinatorId) {
      setError('No hay coordinadores activos disponibles para asignar.');
      return;
    }
    try {
      setSavingInstitutionId(institution.id);
      setError('');
      setSuccess('');
      await institutionManagementService.assignCoordinator(
        institution.id,
        effectiveCoordinatorId,
      );
      await loadCoordinatorAssignments(effectiveCoordinatorId);
      setSuccess('Designación institucional creada correctamente.');
    } catch (err) {
      setError(
        axios.isAxiosError(err)
          ? err.response?.data?.message || 'No fue posible asignar al coordinador.'
          : 'Ocurrió un error inesperado al asignar al coordinador.',
      );
    } finally {
      setSavingInstitutionId(null);
    }
  };

  const handleRevokeCoordinator = async (assignment: CoordinatorInstitution) => {
    try {
      setSavingInstitutionId(assignment.institution_id);
      setError('');
      setSuccess('');
      await institutionManagementService.revokeCoordinator(
        assignment.institution_id,
        assignment.coordinator_id,
      );
      await loadCoordinatorAssignments(assignment.coordinator_id);
      setSuccess('Designación institucional revocada; el cambio ya está registrado.');
    } catch (err) {
      setError(
        axios.isAxiosError(err)
          ? err.response?.data?.message || 'No fue posible revocar la designación.'
          : 'Ocurrió un error inesperado al revocar la designación.',
      );
    } finally {
      setSavingInstitutionId(null);
    }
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
            <h2>Instituciones</h2>
            <p>
              Administra instituciones y designa coordinadores. Los permisos académicos no se
              otorgan por ser administrador.
            </p>
          </div>
          <button
            type="button"
            className="status-refresh-button"
            onClick={() => void loadInstitutions()}
            disabled={loadingInstitutions || creatingInstitution}
          >
            ↻ Actualizar
          </button>
        </div>

        <form className="status-create-form" onSubmit={handleCreateInstitution}>
          <label>
            Nombre de la institución
            <input
              value={institutionForm.name}
              onChange={(event) =>
                setInstitutionForm((current) => ({ ...current, name: event.target.value }))
              }
              disabled={creatingInstitution}
              required
            />
          </label>
          <label>
            Código único
            <input
              value={institutionForm.code}
              onChange={(event) =>
                setInstitutionForm((current) => ({ ...current, code: event.target.value }))
              }
              disabled={creatingInstitution}
              required
            />
          </label>
          <button type="submit" className="status-create-button" disabled={creatingInstitution}>
            {creatingInstitution ? 'Creando...' : 'Crear institución'}
          </button>
        </form>

        {loadingInstitutions ? (
          <div className="status-loading">
            <span className="status-spinner" />
            <p>Cargando instituciones...</p>
          </div>
        ) : institutions.length === 0 ? (
          <div className="status-empty">
            <h3>No hay instituciones registradas</h3>
            <p>Usa el formulario para crear la primera institución.</p>
          </div>
        ) : (
          <div className="status-table-container">
            <table className="status-table">
              <thead>
                <tr>
                  <th>Institución</th>
                  <th>Estado</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {institutions.map((institution) => {
                  const alreadyAssigned = selectedCoordinatorAssignments.some(
                    (assignment) =>
                      assignment.institution_id === institution.id && !assignment.revoked_at,
                  );
                  const saving = savingInstitutionId === institution.id;

                  return (
                    <tr key={institution.id}>
                      <td>
                        <div className="status-user-info">
                          <div>
                            <strong>{institution.name}</strong>
                            <span>{institution.code}</span>
                          </div>
                        </div>
                      </td>
                      <td>
                        <span
                          className={`status-badge ${
                            institution.is_active
                              ? 'status-badge-active'
                              : 'status-badge-inactive'
                          }`}
                        >
                          <span className="status-badge-dot" />
                          {institution.is_active ? 'Activa' : 'Inactiva'}
                        </span>
                      </td>
                      <td>
                        <div className="status-row-actions">
                          <button
                            type="button"
                            className="status-role-button"
                            onClick={() => void handleAssignCoordinator(institution)}
                            disabled={
                              !institution.is_active ||
                              !effectiveCoordinatorId ||
                              alreadyAssigned ||
                              saving
                            }
                          >
                            {alreadyAssigned
                              ? 'Coordinador asignado'
                              : 'Asignar coordinador seleccionado'}
                          </button>
                          <button
                            type="button"
                            className={`status-action-button ${
                              institution.is_active
                                ? 'status-deactivate-button'
                                : 'status-activate-button'
                            }`}
                            onClick={() => void handleInstitutionStatusChange(institution)}
                            disabled={saving}
                          >
                            {saving
                              ? 'Actualizando...'
                              : institution.is_active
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

      <section className="status-users-section">
        <div className="status-section-heading">
          <div>
            <h2>Designaciones de coordinadores</h2>
            <p>Elige un usuario activo con rol coordinator para consultar o revocar su ámbito.</p>
          </div>
          <select
            className="status-filter"
            value={effectiveCoordinatorId}
            onChange={(event) => setSelectedCoordinatorId(event.target.value)}
            aria-label="Seleccionar coordinador"
            disabled={activeCoordinators.length === 0}
          >
            {activeCoordinators.length === 0 ? (
              <option value="">No hay coordinadores activos</option>
            ) : (
              activeCoordinators.map((coordinator) => (
                <option key={coordinator.id} value={coordinator.id}>
                  {coordinator.name} ({coordinator.email})
                </option>
              ))
            )}
          </select>
        </div>

        {loadingCoordinatorAssignments ? (
          <div className="status-loading">
            <span className="status-spinner" />
            <p>Cargando designaciones...</p>
          </div>
        ) : selectedCoordinatorAssignments.length === 0 ? (
          <div className="status-empty">
            <h3>Sin designaciones</h3>
            <p>Este coordinador todavía no tiene instituciones asignadas.</p>
          </div>
        ) : (
          <div className="status-table-container">
            <table className="status-table">
              <thead>
                <tr>
                  <th>Institución</th>
                  <th>Fecha de asignación</th>
                  <th>Estado</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {selectedCoordinatorAssignments.map((assignment) => (
                  <tr key={assignment.id}>
                    <td>{assignment.institution?.name || assignment.institution_id}</td>
                    <td>{new Date(assignment.assigned_at).toLocaleDateString('es-MX')}</td>
                    <td>{assignment.revoked_at ? 'Revocada' : 'Activa'}</td>
                    <td>
                      {!assignment.revoked_at && (
                        <button
                          type="button"
                          className="status-action-button status-deactivate-button"
                          onClick={() => void handleRevokeCoordinator(assignment)}
                          disabled={savingInstitutionId === assignment.institution_id}
                        >
                          Revocar designación
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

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
