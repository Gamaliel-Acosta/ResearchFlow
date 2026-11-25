# Contrato API - Propuestas de investigación

Este documento define el contrato del módulo de propuestas y revisiones implementado inicialmente.

## Estado de implementación

- Implementados: listado, consulta, creación, edición de borradores, estado, historial de revisiones, envío, revisión individual y corrección mediante nueva revisión.
- Pendiente: documentos de revisión, observaciones/retroalimentación liberadas, ámbito institucional de coordinadores y asignación administrativa de evaluadores.
- No implementado: activación de proyectos, rúbricas, evaluaciones institucionales, miembros de proyectos y evidencias confidenciales.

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
- **Roles:** `researcher`, `student`, `coordinator`, `evaluator`, `admin` según alcance
- **Solicitud:** parámetros opcionales de paginación, estado y búsqueda.
- **Respuesta `200`:**

```json
{
  "data": [],
  "meta": {}
}
```

- **Restricciones:**
  - `researcher` solo ve propuestas propias o aquellas en las que tenga participación autorizada.
  - `student` solo obtiene propuestas/proyectos vinculados a membresías activas.
  - `evaluator` solo consulta propuestas asociadas a revisiones asignadas.
  - `coordinator` solo accede dentro de su ámbito institucional.
  - `admin` puede listar usuarios, pero no obtiene por ello acceso administrativo a propuestas confidenciales.

## 2. Consultar propuesta

- **Método:** `GET`
- **Ruta:** `/api/proposals/{proposal}`
- **Roles:** investigadores propietarios, miembros activos, evaluadores asignados y coordinadores autorizados
- **Respuesta `200`:** datos autorizados de la propuesta y documentos visibles.
- **Errores:** `401`, `403`, `404`.
- **Restricciones:** aplicar propiedad, asignación, membresía, ámbito institucional y clasificación documental.
- En la etapa actual, el acceso implementado se limita al investigador propietario, evaluador asignado a la revisión vigente y coordinador con ámbito institucional activo. No hay acceso académico automático para `admin` o `student`.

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
- **Roles:** propietario, miembros activos autorizados, coordinador autorizado y evaluador asignado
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
- **Roles:** `researcher` propietario y `coordinator` autorizado
- **Solicitud:** opcionalmente filtrar por revisión.
- **Respuesta `200`:**

```json
{
  "revision_id": "uuid",
  "feedback": []
}
```

- **Restricciones:**
  - `evaluator` solo consulta su propia evaluación en la revisión asignada.
  - No exponer evaluaciones ajenas ni evaluaciones de revisiones no autorizadas.
  - El propietario solo debe ver retroalimentación liberada institucionalmente.

## Dependencias futuras

La implementación actual ya incluye propuestas, revisiones y estados. Una etapa posterior deberá incorporar documentos con clasificación, membresías y evidencias confidenciales; las evaluaciones, asignaciones y decisiones institucionales están descritas en `evaluations-contract.md`.

## Ambigüedades pendientes

- El repositorio no define una entidad ni un campo para el ámbito institucional de coordinadores. Por seguridad, los coordinadores no reciben acceso académico hasta que exista una regla verificable de ámbito.
- El repositorio no define una estructura de liberación de observaciones o retroalimentación. El endpoint de feedback no se implementó.
- La asignación de evaluadores usa la relación persistida `proposal_revision_evaluators`; no existe endpoint de asignación porque no fue definido en los contratos institucionales existentes.
- Una asignación de evaluador solo concede acceso a esa revisión. Las revisiones anteriores no conceden automáticamente acceso a la revisión vigente corregida.
