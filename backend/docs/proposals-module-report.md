# Informe del módulo de propuestas

## Funcionalidades implementadas

- Creación y consulta de propuestas.
- Edición exclusiva de borradores por el investigador propietario.
- Creación de revisiones, historial y revisión vigente.
- Envío de revisión y propuesta para evaluación.
- Inmutabilidad de revisiones enviadas.
- Corrección mediante una nueva revisión.
- Acceso de evaluadores limitado a revisiones vigentes explícitamente asignadas.
- Bloqueo académico para estudiantes, administradores y coordinadores sin ámbito definido.

## Archivos principales

- Migraciones: `2026_11_24_100000_create_proposals_table.php`, `2026_11_24_100100_create_proposal_revisions_table.php`, `2026_11_24_100200_create_proposal_revision_evaluators_table.php`.
- Modelos: `Proposal`, `ProposalRevision` y relaciones en `User`.
- Controladores: `ProposalController`, `ProposalRevisionController`.
- Requests: `StoreProposalRequest`, `UpdateProposalRequest`, `StoreProposalRevisionRequest`.
- Resources: `ProposalResource`, `ProposalRevisionResource`.
- Policies: `ProposalPolicy`, `ProposalRevisionPolicy`.
- Pruebas: `tests/Feature/ProposalTest.php`.

## Endpoints disponibles

| Método | Ruta | Acceso |
|---|---|---|
| GET | `/api/proposals` | Investigador propietario o evaluador con asignación vigente |
| POST | `/api/proposals` | Investigador |
| GET | `/api/proposals/{proposal}` | Propietario o evaluador asignado a revisión vigente |
| PATCH | `/api/proposals/{proposal}` | Investigador propietario mientras esté en borrador |
| GET | `/api/proposals/{proposal}/status` | Propietario o evaluador asignado |
| GET | `/api/proposals/{proposal}/revisions` | Propietario o evaluador asignado |
| POST | `/api/proposals/{proposal}/revisions` | Investigador propietario |
| GET | `/api/proposals/{proposal}/revisions/{revision}` | Propietario o evaluador asignado |
| POST | `/api/proposals/{proposal}/revisions/{revision}/submit` | Investigador propietario |
| POST | `/api/proposals/{proposal}/submit` | Acceso abreviado a revisión vigente |
| POST | `/api/proposals/{proposal}/revisions/{revision}/correction` | Investigador propietario |

## Permisos aplicados

- Los UUID del propietario no se aceptan desde el cliente.
- Las propuestas pertenecen al usuario autenticado al crearse.
- Las propuestas enviadas no pueden editarse directamente.
- Solo la revisión vigente puede enviarse o corregirse.
- Las correcciones crean una nueva revisión y conservan la revisión anterior.
- Los evaluadores requieren asignación explícita en `proposal_revision_evaluators`.
- Las asignaciones no se trasladan a revisiones posteriores.
- Los coordinadores no tienen acceso académico sin ámbito institucional definido.
- Los administradores no reciben permisos académicos por tener el rol `admin`.

## Migraciones

Las migraciones pueden ejecutarse junto con el resto del backend. Se verificaron con:

`php artisan migrate --pretend`

No se realizó una migración destructiva sobre datos existentes.

## Pruebas

- Pruebas focalizadas del módulo: 14 pruebas y 47 assertions.
- Suite completa: 68 pruebas y 189 assertions.
- Revisión de seguridad final: no se encontraron vulnerabilidades en los cambios revisados.
