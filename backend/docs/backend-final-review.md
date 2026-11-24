# Revisión final del backend

Fecha: 2026-11-23

## Alcance

Esta revisión verifica el backend existente antes de la integración con el frontend. No introduce módulos académicos ni reglas institucionales no definidas en el repositorio.

## Endpoints existentes

| Método | Ruta | Estado | Compatibilidad frontend |
|---|---|---|---|
| POST | `/api/login` | Implementado | Compatible con `authService.login` |
| POST | `/api/logout` | Implementado | Compatible con `authService.logout` |
| GET | `/api/me` | Implementado | Compatible con `authService.me` |
| GET | `/api/admin/users` | Implementado | Compatible con `userManagementService.getUsers` |
| POST | `/api/admin/users` | Implementado | Compatible con `userManagementService.createUser` |
| PATCH | `/api/admin/users/{user}/status` | Implementado | Compatible con `userManagementService.updateStatus` |
| PATCH | `/api/admin/users/{user}/roles` | Implementado | Compatible con `userManagementService.updateRoles` |
| GET | `/sanctum/csrf-cookie` | Provisto por Laravel Sanctum | Compatible con `authService.login` |

## Compatibilidad con Sanctum

- El frontend utiliza cookies, `withCredentials`, XSRF y el guard `web`.
- `auth:sanctum` protege las rutas privadas.
- El login establece `session_version` en la sesión.
- El middleware `session.version` rechaza sesiones cuya versión no coincide.
- Las cuentas deshabilitadas reciben `403` en rutas protegidas.
- El CORS permite `http://localhost:5173` y credenciales.
- La URL de API está fijada a `http://localhost:8000`; debe parametrizarse en despliegues que no usen ese origen.

## Roles institucionales

Los roles están definidos y validados en `Role::CODES`:

- `researcher`
- `student`
- `evaluator`
- `coordinator`
- `admin`

`RoleSeeder` usa `firstOrCreate` y es idempotente. `DatabaseSeeder` invoca el seeder sin crear usuarios administrativos o de prueba.

## RBAC

La implementación dispone de un middleware por roles y protege la administración con `role:admin`. Los códigos de RBAC-01 a RBAC-18 no aparecen documentados en el backend ni en el frontend y no puede verificarse su correspondencia uno a uno sin sus requisitos detallados.

Coberturas verificables:

- Usuario no autenticado: `401`.
- Usuario sin rol autorizado: `403`.
- Cuenta deshabilitada: `403`.
- Definiciones de roles vacías o inválidas: `403`.
- Usuarios con múltiples roles: se concede si poseen al menos uno de los roles requeridos.
- Operaciones administrativas: exclusivas para `admin`.
- Rutas de recursos académicos aún no existen y no deben crear reglas inventadas.

## Reglas institucionales

### BR-01

No existen modelos, migraciones, endpoints, servicios ni políticas para proyectos, revisiones, evaluadores o decisiones institucionales. Por ello, no puede verificarse ni implementarse BR-01 sin definir rutas, estados y entidades concretas. No se reutilizan aprobaciones de revisiones anteriores.

### BR-02

No existe el módulo de membresías ni evidencias confidenciales. No puede verificarse BR-02 ni modificar su acceso con criterios no definidos.

## Compatibilidad del frontend

Los servicios existentes en Agent2 usan exactamente los siete endpoints implementados. El frontend no presenta llamadas API para propuestas, revisiones o retroalimentación. Estos módulos requieren contratos backend antes de implementarse:

- listado y consulta de propuestas;
- creación y edición de borradores;
- gestión de revisiones;
- envío a evaluación;
- consulta de estado;
- consulta de observaciones y retroalimentación.

## Seguridad verificada

- Validación de roles institucionales y rechazo de duplicados.
- Sin `JWT`; Sanctum continúa siendo el mecanismo existente.
- Cambios reales de roles incrementan `session_version`.
- Desactivación real de cuentas incrementa `session_version`.
- Estados sin cambios no revocan una sesión innecesariamente.
- Desactivar la propia cuenta administrativa está bloqueado.
- Las operaciones de administración usan binding por UUID y no confían en propietarios enviados por el frontend.
- No se encontraron vulnerabilidades explotables concretas en el alcance revisado.

## Pruebas

Se agregaron pruebas de sesión de autenticación para:

- login activo;
- login de cuenta deshabilitada;
- consulta de `/api/me`;
- logout y posterior revocación.

Se conservaron las pruebas existentes de RBAC, administración, estado, roles y `session_version`.

Resultado final: 53 pruebas exitosas y 138 assertions.
