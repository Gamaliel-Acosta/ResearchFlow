# Contrato API - Membresías de proyectos

## Permisos

- Todas las rutas usan sesión Sanctum vigente, cuenta activa y autorización Laravel.
- Solo el investigador responsable o un coordinador con ámbito institucional activo administra integrantes.
- Solo se incorporan cuentas activas con rol `student`.
- Un usuario estudiante no puede administrarse ni agregarse a sí mismo.
- La membresía activa se comprueba en cada solicitud a proyectos, tareas y evidencias; revocarla corta el acceso inmediatamente.

## Rutas

### Ver integrantes activos

- `GET /api/projects/{project}/members`
- Permisos: actor con acceso al proyecto.
- Respuesta `200`: registros activos con usuario, roles, actor que incorporó y fecha de incorporación.

### Consultar historial

- `GET /api/projects/{project}/memberships/history`
- Permisos: investigador responsable o coordinador autorizado.
- Respuesta `200`: periodos activos y revocados, con actor/fecha de incorporación y revocación.

### Incorporar estudiante

- `POST /api/projects/{project}/members`
- Permisos: investigador responsable o coordinador autorizado; proyecto activo.
- Body: `{"user_id":"uuid"}`.
- Respuesta `201`: nuevo periodo de membresía y auditoría `added_by`, `joined_at`.
- Un duplicado activo responde `422`.

### Desactivar membresía

- `DELETE /api/projects/{project}/members/{membership}`
- Permisos: investigador responsable o coordinador autorizado; proyecto activo.
- Respuesta `200`: periodo marcado `revoked`, con `revoked_by` y `revoked_at`. El registro histórico no se elimina.

### Reactivar

- `POST /api/projects/{project}/members/{membership}/reactivate`
- Permisos: investigador responsable o coordinador autorizado; proyecto activo.
- Body: vacío.
- Respuesta `201`: crea un nuevo periodo activo para el mismo estudiante, con su propio actor y fecha. No reescribe el periodo revocado.

## Persistencia

`project_memberships` es una tabla histórica por periodo. Los accesos consultan solamente filas `status=active` con `revoked_at IS NULL`, además de verificar que la cuenta del usuario esté activa. Los cambios se serializan bloqueando el proyecto para impedir membresías activas duplicadas concurrentes.
