# ResearchFlow

ResearchFlow gestiona propuestas de investigación, revisiones, evaluaciones institucionales, decisiones de coordinación y proyectos con integrantes, planificación y evidencias protegidas.

## Arquitectura

- **Backend:** PHP 8.4, Laravel 13, Eloquent y PostgreSQL 18.
- **Frontend:** React 19, TypeScript, Vite, Axios y React Router.
- **Autenticación SPA:** Laravel Sanctum con sesiones, cookies y protección CSRF. No se usa JWT ni token personal para iniciar sesión.
- `backend/`: API, migraciones, pruebas y contratos.
- `Projecto/`: interfaz React.

## Funcionalidades integradas

- Inicio/cierre de sesión, recuperación de sesión y revocación por cambio de cuenta/roles.
- Administración de usuarios, roles, estado de cuentas, instituciones y ámbito de coordinadores.
- Propuestas propias, borradores, revisiones inmutables, correcciones como nuevas revisiones y feedback publicado sin identidad del evaluador.
- Rúbrica institucional 1.0, asignaciones, evaluaciones inmutables, decisiones append-only y aislamiento institucional.
- Activación transaccional BR-01; una propuesta activada origina un solo proyecto asociado a la revisión aprobada e institución.
- Proyectos, membresías auditables, hitos, tareas, estados, historial de tareas, evidencias versionadas y descargas privadas con BR-02.
- Las pantallas de proyectos consumen exclusivamente endpoints reales; no reemplazan la API por fixtures de demostración.

## Instalación local

### Backend

Requisitos: PHP 8.4 con `pdo_pgsql`, Composer y PostgreSQL 18.

1. Desde `backend/`, instala dependencias con `composer install`.
2. Copia `.env.example` a `.env`; cambia el nombre de la base por una base local vacía creada para ResearchFlow. No uses una base con datos que deban conservarse.
3. Genera la clave y aplica migraciones:

   ```powershell
   Copy-Item .env.example .env
   php artisan key:generate
   php artisan migrate --seed
   ```

4. Inicia el servidor:

   ```powershell
   php artisan serve --host 127.0.0.1 --port 8000
   ```

La aplicación no crea una cuenta administradora por defecto; provisiónala mediante el procedimiento institucional aprobado. El disco `local` guarda evidencias bajo `storage/app/private`; no ejecutes `storage:link` para ese disco.

### Frontend

En `Projecto/`, instala e inicia:

```powershell
npm ci
npm run dev -- --host 127.0.0.1 --port 5173
```

`VITE_API_BASE_URL` permite cambiar el origen de API (por defecto `http://localhost:8000`). El origen del SPA, `SANCTUM_STATEFUL_DOMAINS`, CORS y dominio/seguridad de cookies deben coincidir. En producción, sirve HTTPS y configura las cookies `Secure`.

### Pruebas y aislamiento de PostgreSQL

- Backend: desde `backend/`, `php artisan test`. PHPUnit utiliza SQLite `:memory:` mediante `phpunit.xml`.
- Frontend: desde `Projecto/`, `npm run lint` y `npm run build`.
- Para probar PostgreSQL, crea primero una base desechable y aislada con un rol de pruebas autorizado; no apuntes `DB_DATABASE` a la base de uso habitual. La suite usa `RefreshDatabase` y recrea el esquema de su conexión de pruebas.
- No ejecutes `migrate:fresh` contra una base institucional ni habitual. Consulta `backend/README.md` para los comandos de pruebas y la configuración aislada.

## Seguridad y ámbitos

- Las rutas protegidas requieren una cuenta activa y `session_version` vigente. El backend decide acceso; los guards React solo mejoran la navegación.
- Investigadores ven sus propuestas y proyectos; estudiantes requieren membresía activa y solo ven tareas asignadas; coordinadores requieren ámbito institucional activo; evaluadores ven revisiones asignadas.
- `admin` no concede acceso académico por sí mismo.
- BR-01 exige dos evaluaciones enviadas favorables de evaluadores distintos sobre la revisión vigente y la decisión más reciente del coordinador favorable. La activación se repite de forma segura: duplicados reciben `409`.
- BR-02 exige autorización en cada petición y descarga; los archivos confidenciales no tienen URL pública. La revocación de membresía corta el acceso inmediatamente.
- La política de clasificación de evidencias, confirmada para esta integración, está especificada en `backend/docs/api/evidences-contract.md`.

## Rutas principales

Todas las rutas indicadas requieren sesión Sanctum vigente, salvo `POST /api/login`.

| Módulo | Endpoints |
|---|---|
| Sesión | `POST /api/login`, `POST /api/logout`, `GET /api/me` |
| Propuestas | `GET/POST /api/proposals`, `GET/PATCH /api/proposals/{proposal}`, estado, revisiones, envío/corrección y feedback |
| Evaluaciones | rúbrica activa, asignaciones de evaluadores, borradores/envío, comparativa, decisiones e historial |
| BR-01 | `GET /api/proposals/{proposal}/activation-readiness`, `POST /api/proposals/{proposal}/activate` |
| Proyectos | `GET /api/projects`, `GET/PATCH /api/projects/{project}` |
| Integrantes | `GET/POST /api/projects/{project}/members`, desactivación/reactivación e historial |
| Planificación | hitos, tareas, estado estudiantil e historial de tareas |
| Evidencias | `GET /api/projects/{project}/evidences`, `POST /api/projects/{project}/tasks/{task}/evidences`, `GET /api/evidences/{evidence}/download` |
| Administración | usuarios, roles, estado, instituciones, coordinadores y asociación propuesta-institución |

Los métodos HTTP, cuerpos, respuestas y permisos completos se encuentran en los contratos dentro de `backend/docs/api/`.

## Documentación

- [Propuestas](backend/docs/api/proposals-contract.md)
- [Evaluaciones y BR-01](backend/docs/api/evaluations-contract.md)
- [Proyectos y activación](backend/docs/api/projects-contract.md)
- [Membresías](backend/docs/api/memberships-contract.md)
- [Hitos y tareas](backend/docs/api/planning-contract.md)
- [Evidencias y BR-02](backend/docs/api/evidences-contract.md)
- [Roles y permisos](backend/docs/roles-permissions.md)

## Validación de esta integración

La suite automatizada de backend y las tareas de lint/build de frontend se ejecutan según los comandos anteriores. La validación efectiva de PostgreSQL depende de una base de pruebas aislada; no se debe deducir que la base local habitual es desechable.
