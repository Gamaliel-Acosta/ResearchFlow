# Contrato API - Activación y proyectos

## Convenciones

- Base: `/api`.
- Autenticación: Laravel Sanctum con cookie de sesión y protección CSRF. Todas las rutas exigen cuenta activa y `session_version` vigente.
- Los IDs son UUID. El servidor obtiene al actor de la sesión.
- `401`: sesión ausente o revocada; `403`: sin permiso; `404`: recurso ajeno/invisible; `409`: proyecto ya activado; `422`: validación o requisito de negocio incumplido.
- No existe `POST /api/projects`: un proyecto se crea exclusivamente mediante la activación BR-01.

## BR-01: verificar y activar

### Consultar preparación

- `GET /api/proposals/{proposal}/activation-readiness`
- Rol: `coordinator` con ámbito institucional activo sobre la propuesta.
- Respuesta `200`:

```json
{
  "ready": true,
  "revision_id": "uuid",
  "favorable_evaluation_count": 2,
  "coordinator_decision": {
    "decision": "favorable",
    "decision_number": 1,
    "decided_at": "2026-11-24T18:00:00Z"
  },
  "already_activated": false
}
```

La respuesta es informativa; no concede permiso ni sustituye la validación del endpoint de activación.

### Activar proyecto

- `POST /api/proposals/{proposal}/activate`
- Rol: `coordinator` con ámbito institucional activo.
- Body: vacío.
- Respuesta `201`: recurso del proyecto creado.
- Validaciones transaccionales: la propuesta y revisión vigente están enviadas; hay al menos dos evaluaciones enviadas con veredicto `favorable`, de evaluadores distintos y asociadas a esa misma revisión; la decisión más reciente del coordinador para esa revisión es `favorable`; la institución está activa y dentro del ámbito del coordinador.
- Repetir la activación devuelve `409`. La tabla `projects` impone además unicidad por propuesta.
- El proyecto conserva `proposal_id`, `source_revision_id`, `institution_id`, `activated_by` y `activated_at`. La institución de una propuesta que ya originó un proyecto no se puede cambiar.

## Consultar y administrar proyectos

### Listar

- `GET /api/projects?per_page=25`
- Roles: `researcher`, `student`, `coordinator`, con visibilidad por propietario, membresía activa o ámbito institucional respectivamente.
- Respuesta `200`: colección paginada `data`, `links` y `meta`.
- `admin` sin otro rol académico aplicable no obtiene proyectos por administrar usuarios o instituciones.

### Detalle

- `GET /api/projects/{project}`
- Permisos: investigador responsable, coordinador autorizado o estudiante con membresía activa.
- Respuesta `200`: `id`, `code`, `proposal_id`, `source_revision_id`, `institution_id`, `title`, `description`, `status`, `activated_by`, `activated_at`, `principal_investigator`, `source_revision` e `institution`.

### Actualizar datos permitidos

- `PATCH /api/projects/{project}`
- Permisos: investigador responsable o coordinador con ámbito vigente.
- Body parcial:

```json
{"title":"Título actualizado","description":"Descripción","status":"suspended"}
```

- Campos editables: `title`, `description`, `status` (`active`, `suspended`, `completed`). No se permite alterar propuesta, revisión de origen, institución, actor ni fecha de activación.
- Las operaciones de seguimiento y carga de evidencia requieren estado `active`.

## Ciclo de vida y alcance de esta versión

La activación crea el proyecto en `active`. El responsable o coordinador autorizado puede suspenderlo, reactivarlo o marcarlo `completed`; no hay borrado de proyectos. No se inventan campos presupuestarios ni fechas de vigencia que no existan en la propuesta aprobada.

Los contratos complementarios describen [membresías](memberships-contract.md), [planificación](planning-contract.md) y [evidencias](evidences-contract.md).
