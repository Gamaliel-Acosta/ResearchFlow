# Contrato API - Propuestas de investigación

Este documento define el contrato del módulo de propuestas y revisiones implementado inicialmente.

## Estado de implementación

- Implementados: listado y consulta por alcance, creación y edición de borradores, documentos PDF privados por revisión, estado, historial de revisiones, envío, corrección mediante nueva revisión, evaluaciones, decisiones institucionales y activación de proyectos BR-01. Los contratos relacionados están en `evaluations-contract.md` y `projects-contract.md`.
- Pendiente: una interfaz administrativa para asociar propuestas con instituciones.

## Convenciones generales

- Base: `/api`
- Autenticación: `Laravel Sanctum`, mediante sesiones y cookies.
- Las rutas protegidas exigen que la sesión tenga el `session_version` vigente y que la cuenta esté activa.
- Respuestas de autorización:
  - `401 Unauthorized`: sesión ausente o revocada.
  - `403 Forbidden`: cuenta deshabilitada o recurso fuera del alcance permitido.
  - `404 Not Found`: recurso inexistente o no visible para el usuario.
- Los UUID de propietario, roles y evaluadores no deben ser aceptados como permisos implícitos.
- Las operaciones que cambien estado deben usar transacciones y validaciones por recurso.
- La propuesta puede tener `institution_id` nulo. Los coordinadores solo pueden verla si la institución está activa y tienen una asignación institucional activa; las propuestas sin institución quedan fuera de ese ámbito.

## 1. Listar propuestas

- **Método:** `GET`
- **Ruta:** `/api/proposals`
- **Roles:** `researcher`, `evaluator`, `coordinator` según alcance
- **Solicitud:** parámetros opcionales de paginación, estado y búsqueda.
- **Respuesta `200`:**

```json
{
  "data": [],
  "meta": {}
}
```

- **Restricciones:**
  - `researcher` solo ve propuestas propias.
  - `evaluator` solo consulta propuestas asociadas a revisiones asignadas.
  - `coordinator` solo accede dentro de su ámbito institucional.
  - `student` y `admin` no obtienen acceso a propuestas por su rol actual.

## 2. Consultar propuesta

- **Método:** `GET`
- **Ruta:** `/api/proposals/{proposal}`
- **Roles:** investigador propietario, evaluador asignado a la revisión vigente y coordinador autorizado
- **Respuesta `200`:** datos autorizados de la propuesta y documentos visibles.
- **Errores:** `401`, `403`, `404`.
- **Restricciones:** aplicar propiedad, asignación, membresía, ámbito institucional y clasificación documental.
- El acceso a propuestas se limita al investigador propietario, evaluador asignado a la revisión vigente y coordinador con ámbito institucional activo. `student` y `admin` no obtienen acceso a propuestas por sus roles; la membresía estudiantil da acceso únicamente a proyectos y recursos autorizados.

## 3. Crear propuesta

- **Método:** `POST`
- **Ruta:** `/api/proposals`
- **Rol autorizado:** `researcher`
- **Body:**

```json
{
  "title": "Título",
  "description": "Descripción",
  "category": "categoría opcional",
  "metadata": {}
}
```

- **Validaciones:** título obligatorio y longitud máxima; campos conocidos permitidos; metadatos en formato válido.
- **Respuesta `201`:** propuesta creada en estado borrador.
- **Restricciones:** el propietario se deriva de la sesión. No aceptar un UUID de propietario enviado por el cliente.

## 4. Editar borrador

- **Método:** `PATCH`
- **Ruta:** `/api/proposals/{proposal}`
- **Rol autorizado:** `researcher` propietario
- **Body:** campos editables de la propuesta. Debe existir al menos un campo válido.
- **Respuesta `200`:** propuesta actualizada.
- **Errores:** `422` por validación o estado no editable; `403` por propiedad; `404`.
- **Restricción:** solo se pueden modificar propuestas propias en estado borrador.

## 5. Gestionar revisiones

Las revisiones representan instancias enviadas e evaluables. Una revisión enviada es inmutable.

### Crear borrador de revisión

- **Método:** `POST`
- **Ruta:** `/api/proposals/{proposal}/revisions`
- **Rol autorizado:** `researcher` propietario
- **Body:** documentos y metadatos permitidos por la versión vigente.
- **Respuesta `201`:** nueva revisión en estado borrador.
- **Restricciones:** solo si el propietario puede preparar una revisión y la propuesta lo permite.

### Consultar revisiones

- **Método:** `GET`
- **Ruta:** `/api/proposals/{proposal}/revisions`
- **Roles:** propietario, coordinador autorizado y evaluador asignado
- **Respuesta `200`:** revisiones visibles según asignación y clasificación.
- **Restricción:** no revelar documentos o observaciones fuera del alcance.

### Consultar revisión individual

- **Método:** `GET`
- **Ruta:** `/api/proposals/{proposal}/revisions/{revision}`
- **Roles:** propietario, coordinador autorizado y evaluador asignado
- **Respuesta `200`:** revisión y documentos autorizados.
- **Errores:** `403`, `404`.

### Corrección de una revisión enviada

- **Método:** `POST`
- **Ruta:** `/api/proposals/{proposal}/revisions/{revision}/correction`
- **Rol autorizado:** `researcher` propietario
- **Body:** cambios o documentos necesarios para la corrección.
- **Respuesta `201`:** crea una revisión nueva.
- **Restricciones:**
  - No modificar ni eliminar una revisión enviada.
  - El nuevo borrador debe conservar trazabilidad con la revisión corregida.
  - No reutilizar evaluadores ni aprobaciones de revisiones anteriores sin una asignación vigente.

## 6. Enviar propuesta a evaluación

- **Método:** `POST`
- **Rutas implementadas:**
  - `/api/proposals/{proposal}/revisions/{revision}/submit`
  - `/api/proposals/{proposal}/submit` como acceso abreviado a la revisión vigente
- **Rol autorizado:** `researcher` propietario
- **Body:** opcionalmente una confirmación o comentarios administrativos permitidos.
- **Respuesta `200`:** revisión cambia a estado enviado.
- **Validaciones:**
  - Todos los campos obligatorios deben estar completos.
  - La revisión debe estar en borrador.
  - El envío debe crear una transición de estado válida.
- **Restricciones:** no aceptar cambios posteriores a una revisión enviada. Cualquier corrección debe crear una revisión nueva.
- **Implementación adicional:** solo la revisión vigente puede enviarse. Una revisión enviada se marca como inmutable y no tiene endpoints de edición.

## 7. Consultar estado

- **Método:** `GET`
- **Ruta:** `/api/proposals/{proposal}/status`
- **Roles:** propietario, coordinador autorizado y evaluador asignado
- **Respuesta `200`:**

```json
{
  "proposal_status": "draft",
  "revision_status": "submitted",
  "revision_id": "uuid",
  "submitted_at": "2026-11-23T00:00:00Z"
}
```

- **Restricciones:** el estado y la revisión visibles deben corresponder a la revisión vigente autorizada.

## 8. Consultar observaciones y retroalimentación

- **Método:** `GET`
- **Ruta:** `/api/proposals/{proposal}/feedback`
- **Rol:** `researcher` propietario.
- Antes de una decisión institucional de la revisión vigente, responde `403` con el mensaje `La retroalimentación estará disponible después de la decisión del coordinador.`. Otros errores `403` representan falta de autorización y no deben tratarse como feedback pendiente.
- **Respuesta `200`:**

```json
{
  "data": {
    "proposal_id": "uuid",
    "revision_id": "uuid",
    "decision": {},
    "evaluations": []
  }
}
```

- **Restricciones:**
  - `evaluator` solo consulta su propia evaluación en la revisión asignada.
  - No exponer evaluaciones ajenas ni evaluaciones de revisiones no autorizadas.
  - El propietario solo ve evaluaciones enviadas de la revisión vigente después de que exista una decisión del coordinador.
  - No se incluye identidad del evaluador, incluso cuando el investigador tenga también rol `coordinator`.

## 9. Documentos PDF de una revisión

- **Cargar:** `POST /api/proposals/{proposal}/revisions/{revision}/documents`
  - Rol: investigador propietario; la propuesta y revisión deben ser la revisión vigente en estado borrador.
  - Body `multipart/form-data`: `file`, obligatorio, PDF con MIME detectado y firma `%PDF-`, máximo 15 MB.
  - Respuesta `201`: metadatos del documento; no incluye ruta ni URL del almacenamiento.
- **Consultar:** `GET /api/proposals/{proposal}/revisions/{revision}/documents`
  - Propietario, evaluador asignado a la revisión vigente y coordinador con ámbito institucional autorizado.
- **Descargar:** `GET /api/proposals/{proposal}/revisions/{revision}/documents/{document}/download`
  - Requiere los mismos permisos de consulta y comprueba que propuesta, revisión y documento estén relacionados.
  - Transmite el archivo desde el disco privado configurado; no emite enlaces públicos ni URLs del proveedor.
- Cada registro se asocia a la propuesta y su revisión, con disco, ruta privada, nombre, MIME, tamaño, SHA-256 y usuario que lo cargó. PostgreSQL solo almacena metadatos, nunca el contenido binario.

## Integración con proyectos

Una decisión favorable no crea por sí sola el proyecto. El coordinador debe activar la propuesta vigente mediante `POST /api/proposals/{proposal}/activate`, que revalida BR-01 en una transacción y conserva la revisión e institución aprobadas. Los proyectos, membresías, hitos, tareas y evidencias se describen en `projects-contract.md`, `memberships-contract.md`, `planning-contract.md` y `evidences-contract.md`.

## Limitaciones pendientes

- La asociación de propuestas con instituciones dispone de un endpoint exclusivo para admin, pero la interfaz aún no incluye descubrimiento ni asignación de propuestas.
- No existe una interfaz administrativa para descubrir propuestas sin institución y asignarles institución; el endpoint exclusivo de admin sí existe.
- No existe distinción institucional entre observaciones privadas y públicas. La respuesta al investigador excluye identidad de evaluadores y solo libera evaluaciones después de una decisión.
- Una asignación de evaluador solo concede acceso a esa revisión. Las revisiones anteriores no conceden automáticamente acceso a la revisión vigente corregida.
