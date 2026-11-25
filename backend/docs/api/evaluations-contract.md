# Contrato API - Evaluaciones de propuestas

## Convenciones

- Base URL: `/api`.
- Autenticación: Sanctum stateful mediante cookies y sesión.
- Todas las rutas requieren usuario activo y sesión con `session_version` vigente.
- Los IDs son UUID; el servidor deriva el evaluador/coordinador del usuario autenticado.
- Los borradores de evaluación son visibles solo para el evaluador asignado y el coordinador autorizado. El investigador solo ve evaluaciones después de una decisión del coordinador.
- Las respuestas de validación usan `422`; una sesión ausente/revocada usa `401`; falta de permisos usa `403`; una asignación ajena o fuera de la revisión vigente devuelve `404`.

## Rúbrica fija v1.0

Nombre: **Rúbrica de evaluación de propuestas de investigación**. Máximo: `100.00`.

| Orden | Criterio | Peso |
|---:|---|---:|
| 1 | Planteamiento y justificación del problema | 20% |
| 2 | Objetivos y alcance de la investigación | 15% |
| 3 | Fundamentación teórica y antecedentes | 15% |
| 4 | Diseño metodológico | 25% |
| 5 | Viabilidad y planificación | 15% |
| 6 | Impacto, ética y responsabilidad | 10% |

Cada criterio conserva descripción, aspectos de evaluación y los cinco descriptores comunes:

| Puntuación | Nivel | Descripción |
|---:|---|---|
| 0 | No presentado | No existe información suficiente para evaluar el criterio. |
| 1 | Deficiente | Presenta problemas importantes y no satisface los requisitos básicos. |
| 2 | Parcial | Cumple algunos requisitos, pero necesita mejoras relevantes. |
| 3 | Satisfactorio | Cumple los requisitos establecidos con observaciones menores. |
| 4 | Excelente | Cumple plenamente los requisitos y presenta una fundamentación sólida. |

La rúbrica se instala idempotentemente por `EvaluationRubricSeeder`, invocado desde `DatabaseSeeder`. No hay endpoint para editar una rúbrica. Las evaluaciones conservan `rubric_id` y por tanto la versión utilizada.

## Cálculo y veredicto

Para cada criterio `P_i = (S_i / 4) * W_i`; la calificación es `C = suma(P_i)`. No se redondean los criterios individualmente. El resultado final se guarda con dos decimales y máximo 100.

| Calificación | Veredicto sugerido |
|---|---|
| 85.00–100.00 | `favorable` |
| 70.00–84.99 | `requires_changes` |
| 0.00–69.99 | `unfavorable` |

El veredicto es seleccionado y enviado por el evaluador. Si difiere del sugerido, `verdict_justification` es obligatorio. La puntuación nunca toma la decisión por sí sola.

## Rutas de evaluación

### Consultar la rúbrica activa

- `GET /api/evaluation-rubrics/active`
- Rol: `evaluator`.
- Respuesta `200`:

```json
{
  "data": {
    "id": "uuid",
    "name": "Rúbrica de evaluación de propuestas de investigación",
    "version": "1.0",
    "maximum_score": "100.00",
    "criteria": [
      {
        "id": "uuid",
        "name": "Diseño metodológico",
        "weight": "25.00",
        "position": 4,
        "description": "...",
        "descriptors": {
          "aspects": [],
          "levels": [
            {
              "score": 0,
              "label": "No presentado",
              "description": "No existe información suficiente para evaluar el criterio."
            }
          ]
        }
      }
    ]
  }
}
```

### Asignar evaluadores

- `GET /api/proposals/{proposal}/revisions/{revision}/assignments`
- Rol: `coordinator` con ámbito activo sobre la institución de la propuesta.
- Respuesta `200`: asignaciones `assigned`, `completed` o `cancelled` para esa revisión, con `evaluator_id` y `evaluator_name` de cada asignación visibles para el coordinador autorizado.
- La respuesta incluye el investigador propietario y los campos de la revisión vigente. El evaluador solo recibe sus propias asignaciones mediante `/api/evaluator/assignments`, con su propia identidad.

- `POST /api/proposals/{proposal}/revisions/{revision}/assignments`
- Rol: `coordinator` con ámbito activo sobre la institución de la propuesta.
- La revisión debe ser la vigente y estar enviada.
- Body:

```json
{"evaluator_ids":["uuid-1","uuid-2"]}
```

- Cada usuario debe estar activo y tener rol `evaluator`; los UUID repetidos y asignaciones existentes no canceladas se rechazan.
- Respuesta `201`: colección de asignaciones con `id`, `status`, `assigned_at`, revisión y su contenido.
- Las asignaciones canceladas conservan su auditoría; una posterior reasignación crea otra fila de historial.

### Cancelar asignación

- `DELETE /api/coordinator/assignments/{assignment}`
- Rol: `coordinator` con ámbito activo sobre la institución.
- Solo una asignación vigente sin completar puede cancelarse.
- Body opcional: `{"cancellation_reason":"Motivo"}`.
- Respuesta `200`: estado `cancelled`, `cancelled_at` y motivo. La fila se conserva.

### Listar asignaciones del evaluador

- `GET /api/evaluator/assignments`
- Rol: `evaluator`.
- Solo devuelve asignaciones cuyo `evaluator_id` corresponde al usuario autenticado.
- Respuesta `200`: lista paginada con estados `assigned`, `completed` o `cancelled`.

### Consultar una asignación

- `GET /api/evaluator/assignments/{assignment}`
- Rol: `evaluator` asignado.
- No revela asignaciones ajenas.
- Respuesta `200`: estado, revisión asignada y contenido de esa revisión.

### Consultar evaluación propia

- `GET /api/evaluator/assignments/{assignment}/evaluation`
- Rol: `evaluator` asignado.
- Respuesta `200`: `data: null` si aún no existe evaluación, o la evaluación propia.
- La asignación debe ser de la revisión enviada vigente; asignaciones canceladas u obsoletas no dan acceso.

### Guardar borrador

- `PUT /api/evaluator/assignments/{assignment}/evaluation`
- Rol: evaluador asignado con asignación `assigned`.
- Body parcial:

```json
{
  "responses": [
    {"criterion_id":"uuid","score":3,"observations":"Observación"}
  ],
  "verdict": "favorable",
  "verdict_justification": null,
  "general_comments": "Comentarios"
}
```

- `responses` puede ser parcial mientras sea borrador. Cada score es entero de 0 a 4, sin repetir criterio, y cada respuesta debe pertenecer a la versión de rúbrica asociada.
- Puntuaciones 0, 1 o 2 exigen observaciones.
- Respuesta `200`: evaluación `draft`; calificación y sugerencia solo se muestran cuando están respondidos los seis criterios.

### Enviar evaluación

- `POST /api/evaluator/assignments/{assignment}/evaluation/submit`
- Rol: evaluador asignado con asignación `assigned`.
- Body:

```json
{
  "verdict": "requires_changes",
  "verdict_justification": "Justificación si difiere del sugerido.",
  "general_comments": "Comentarios generales"
}
```

- Requiere seis respuestas, todas con score válido y observaciones obligatorias para score 0–2.
- Si el veredicto difiere del sugerido, requiere justificación.
- Respuesta `200`: evaluación `submitted`, score calculado, sugerencia, veredicto seleccionado, versión de rúbrica y fecha de envío.
- La evaluación queda inmutable y la asignación pasa a `completed`.

## Evaluaciones y decisiones del coordinador

### Consultar evaluaciones enviadas

- `GET /api/proposals/{proposal}/revisions/{revision}/evaluations`
- Rol: `coordinator` con ámbito activo sobre la institución de la propuesta.
- Solo devuelve evaluaciones enviadas y asignaciones completadas para esa revisión. Los borradores no se exponen.

### Registrar decisión

- `POST /api/proposals/{proposal}/revisions/{revision}/decision`
- Rol: `coordinator` con ámbito activo.
- Solo sobre la revisión enviada y vigente.
- Body:

```json
{"decision":"favorable","observations":"Decisión y observaciones"}
```

- Valores: `favorable`, `requires_changes`, `unfavorable`.
- Respuesta `201`: decisión con coordinador, secuencia auditable y fecha.
- Cada envío añade una decisión; no sobrescribe las anteriores. La decisión más reciente es la que determina BR-01.

### Consultar historial de decisiones

- `GET /api/proposals/{proposal}/revisions/{revision}/decisions`
- Rol: `coordinator` con ámbito activo sobre la institución de la propuesta.
- Respuesta `200`: historial completo ordenado por `decision_number`.

## Retroalimentación del investigador

- `GET /api/proposals/{proposal}/feedback`
- Rol: investigador propietario.
- Antes de que exista una decisión del coordinador para la revisión vigente, responde `403`.
- Después, muestra solo evaluaciones enviadas de esa revisión y la decisión más reciente. No incluye identidad de los evaluadores.
- La identidad del evaluador se expone únicamente en la consulta de evaluaciones del coordinador autorizado, no en la respuesta de retroalimentación al investigador, incluso si tiene también el rol `coordinator`.
- En esta etapa, una decisión registra y libera las observaciones de evaluaciones enviadas para la revisión. No existe un campo institucional de comentario privado/público; si se necesita esa distinción, debe definirse y versionarse antes de ampliar el contrato.

## Ámbito institucional

Instituciones y asignaciones de coordinadores se administran solo por `admin`. Los cambios de ámbito se auditan con asignador, fecha, revocador y fecha de revocación. Una propuesta puede permanecer sin `institution_id`; coordinadores no pueden verla ni operarla hasta la asignación administrativa.

- `GET /api/admin/institutions`
- `POST /api/admin/institutions` (`name`, `code`, `is_active` opcional)
- `PATCH /api/admin/institutions/{institution}`
- `POST /api/admin/institutions/{institution}/coordinators` (`coordinator_id`)
- `GET /api/admin/coordinators/{coordinator}/institutions`
- `DELETE /api/admin/institutions/{institution}/coordinators/{coordinator}`
- `PATCH /api/admin/proposals/{proposal}/institution` (`institution_id`)

Un admin no recibe permisos académicos por administrar instituciones. No existe endpoint para que un coordinador altere su ámbito.

## Persistencia y relaciones

- `institutions`: UUID, nombre, código único, estado activo y timestamps.
- `coordinator_institutions`: coordinador, institución, administrador asignador, fecha de asignación y datos de revocación. Conserva el historial; solo asignaciones no revocadas otorgan ámbito.
- `proposals.institution_id`: FK nullable. Las propuestas existentes permanecen sin institución.
- `proposal_revision_evaluators`: tabla existente ampliada con ID estable, estado, fechas y actores de asignación/completado/cancelación. La clave primaria de asignación permite mantener varias filas históricas para una misma pareja revisión/evaluador; la aplicación impide asignaciones duplicadas no canceladas.
- `evaluation_rubrics` 1:N `evaluation_criteria`; `evaluations` referencia una asignación y una versión de rúbrica; `evaluation_responses` referencia evaluación y criterio.
- `coordinator_decisions` conserva registros append-only ordenados por `decision_number`, por propuesta y revisión.

Las migraciones agregan instituciones, alcance de coordinadores, extensión del pivot existente y las tablas de rúbrica/evaluación/respuestas/decisiones. La extensión del pivot rellena IDs/fechas de filas existentes; no elimina asignaciones ni asigna instituciones a propuestas antiguas.

## BR-01

`ProposalActivationReadinessService` valida que la revisión vigente y enviada tenga al menos dos evaluaciones enviadas con veredicto `favorable` de distintos evaluadores y que la decisión más reciente del coordinador para esa revisión sea `favorable`. No existe recurso ni flujo de activación de proyectos; el servicio queda preparado para que una futura activación lo invoque. La puntuación numérica no participa en esa decisión.

## BR-02 y pendientes de integración

En el repositorio todavía no existen proyectos, membresías, tareas ni evidencias confidenciales. No se implementó acceso estudiantil a evidencias ni una regla de membresía; el frontend real no consulta rutas de proyecto inexistentes y no simula BR-02.

Propuesta para una futura integración (pendiente; no representa recursos implementados):

1. Añadir entidades y migraciones para proyectos, membresías con `revoked_at`, tareas vinculadas al proyecto y evidencias con clasificación y metadatos de almacenamiento.
2. Autorizar cada lectura/escritura en Laravel mediante policies: cuenta activa, membresía activa, asignación de tarea y clasificación permitida. No aceptar propietario, estado de membresía o clasificación como prueba de autorización enviada por el cliente.
3. Al revocar membresía, negar inmediatamente nuevas solicitudes y descargas; evitar enlaces de almacenamiento de larga duración. Registrar actor y fecha de cada revocación/cambio de clasificación.
4. Probar acceso permitido/denegado por rol, pertenencia, asignación y clasificación, incluida revocación, antes de conectar la UI.
5. Implementar los endpoints y contrato API antes de habilitar pantallas reales de proyectos, tareas o evidencias.

Tampoco existe una política institucional para anonimizar evaluadores o clasificar observaciones como privadas. El contrato actual no expone identidad al investigador y libera feedback solo después de una decisión.
