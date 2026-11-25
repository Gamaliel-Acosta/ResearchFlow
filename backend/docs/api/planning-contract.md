# Contrato API - Hitos, tareas y avance

## Hitos

- `GET /api/projects/{project}/milestones`: actor con acceso al proyecto; incluye fecha objetivo, estado derivado, total de tareas, tareas completadas y porcentaje.
- `POST /api/projects/{project}/milestones`: responsable o coordinador autorizado; proyecto activo. Body requerido `title`; opcionales `description`, `target_date`.
- `PATCH /api/projects/{project}/milestones/{milestone}`: responsable o coordinador autorizado; proyecto activo. Body parcial: `title`, `description`, `target_date`.

El estado del hito se deriva de las tareas relacionadas: `completed` si todas están completas y existe al menos una; `in_progress` si alguna está completa; `overdue` si venció y no se completó; en otro caso `pending`. El porcentaje es tareas completadas / total de tareas.

## Tareas

- `GET /api/projects/{project}/tasks`
  - Responsable/coordinador: tareas del proyecto.
  - Estudiante: únicamente tareas asignadas a su cuenta con membresía activa.
- `POST /api/projects/{project}/tasks`
  - Responsable/coordinador; proyecto activo.
  - Body: `title`, `assigned_to` UUID, opcionales `description`, `milestone_id`, `priority` (`low`, `medium`, `high`) y `due_date`.
  - La persona asignada debe estar activa; los estudiantes deben ser integrantes activos del mismo proyecto. Solo se puede asignar a estudiantes integrantes o al investigador responsable.
- `PATCH /api/projects/{project}/tasks/{task}`
  - Responsable/coordinador; solo campos de planificación: título, descripción, responsable, hito, prioridad y fecha.
- `PATCH /api/projects/{project}/tasks/{task}/status`
  - Responsable/coordinador o estudiante responsable de esa tarea con membresía activa.
  - Body: `{"status":"todo|in_progress|in_review|completed"}`.
  - El estudiante no puede modificar descripciones, asignaciones, fechas, prioridad ni tareas ajenas.
- `GET /api/projects/{project}/tasks/{task}/history`
  - Responsable/coordinador o estudiante asignado con membresía activa.
  - Respuesta: eventos con actor, fecha, acción y valores modificados.

Las tareas deben pertenecer al proyecto indicado. Si se relaciona un hito, también debe pertenecer al mismo proyecto; las claves foráneas compuestas lo refuerzan en la base de datos. Cada creación, edición o cambio de estado registra un evento append-only en `project_task_events`.

## Ciclo operativo

No se aceptan cambios de seguimiento cuando el proyecto está `suspended` o `completed`. La autorización y el estado se comprueban en Laravel para cada petición; la UI es complementaria.
