# Roles y permisos de ResearchFlow

La autenticación del SPA usa Laravel Sanctum con cookies, sesiones y CSRF. Laravel aplica la cuenta activa, la versión vigente de sesión, el rol y el alcance del recurso en cada ruta. Los roles son acumulables, pero el alcance de cada capacidad no se expande por tener otro rol.

| Rol | Capacidades del módulo académico |
|---|---|
| `researcher` | Crear y administrar propuestas propias; ver feedback publicado; gestionar proyectos que originó, integrantes, hitos, tareas y evidencias. No ve propuestas ajenas por ser investigador. |
| `student` | Ver proyectos con membresía activa; ver solo tareas asignadas; actualizar únicamente su estado y cargar evidencia confidencial vinculada a esa tarea; consultar recursos según la política BR-02. No administra membresías. |
| `evaluator` | Ver solo revisiones asignadas vigentes y su propia evaluación; redactar y enviar evaluaciones inmutables. No obtiene acceso a proyectos por su rol. |
| `coordinator` | Acceder a propuestas y proyectos de instituciones activas asignadas; asignar evaluadores, registrar decisiones, activar propuestas que cumplan BR-01 y gestionar proyectos dentro de ese ámbito. |
| `admin` | Administrar usuarios, roles, estados, instituciones y designaciones de coordinadores. `admin` no otorga por sí solo acceso a propuestas, evaluaciones, proyectos, membresías ni evidencias confidenciales. |

## Combinaciones de roles

- Una combinación de roles representa capacidades adicionales únicamente en su propio ámbito; no omite propiedad, asignación, institución, membresía ni clasificación.
- `admin + student` puede acceder a recursos solo si cumple los requisitos del rol estudiante (incluida membresía activa y asignación para evidencia confidencial).
- `admin + coordinator` conserva únicamente el ámbito institucional asignado para actuar como coordinador.
- `researcher + student` solo administra proyectos que originó como investigador; el rol estudiantil no amplía esos permisos a proyectos ajenos.
- La asignación o revocación de roles incrementa `session_version` cuando cambia el conjunto, invalidando sesiones previas. La desactivación de cuenta también revoca el acceso.

Los contratos de endpoints están en `api/proposals-contract.md`, `api/evaluations-contract.md`, `api/projects-contract.md`, `api/memberships-contract.md`, `api/planning-contract.md` y `api/evidences-contract.md`.
