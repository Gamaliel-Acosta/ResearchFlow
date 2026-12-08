# Auditoría de integración ResearchFlow

Auditoría estática actualizada tras implementar el flujo de propuestas y documentos PDF. No se inspeccionaron archivos `.env` ni se ejecutaron migraciones contra bases persistentes; los valores efectivos de despliegue no quedan verificados.

## 1. Estado del frontend

- React + TypeScript con React Router y Axios centralizado en `src/services/api.ts`. Usa `VITE_API_BASE_URL` o, por defecto, `http://localhost:8000`; las rutas de servicio ya agregan `/api`.
- Autenticación por sesión: solicita `/sanctum/csrf-cookie`, inicia/cierra sesión y recupera el usuario con `/api/login`, `/api/logout` y `/api/me`. Axios envía cookies y XSRF.
- Dashboard, propuestas, evaluaciones, proyectos/hitos/tareas/evidencias, asistente IA y administración de usuarios/instituciones tienen servicios HTTP asociados.
- El formulario de propuestas carga PDFs con `FormData`; el detalle consulta los documentos autorizados y permite descargarlos mediante el backend. El modo demo mantiene sus datos locales sin llamar al endpoint real.
- El modo demo se activa explícitamente en `localStorage`. Las propuestas y varias operaciones de evaluación usan fixtures en ese modo; el Dashboard continúa consultando el backend. No es un simulador integral de todos los módulos.

## 2. Estado del backend

- Laravel 13 y Sanctum 4; `routes/api.php` define las rutas de autenticación, dashboard, propuestas/revisiones, evaluación, proyectos, evidencias, asistente y administración. Las rutas de negocio están bajo `auth:sanctum` y `session.version`, con controles por rol en varias rutas.
- `bootstrap/app.php` habilita `statefulApi()` y respuestas JSON para rutas API.
- La configuración incluye conexión PostgreSQL, pero `config/database.php` establece SQLite como conexión predeterminada. El uso real de PostgreSQL depende de `DB_CONNECTION` en el entorno de ejecución, cuyo valor no se comprobó.
- Los documentos de propuestas se asocian a revisiones y se almacenan por Laravel Storage en el disco privado configurado. PostgreSQL conserva metadatos, no binarios. El disco admite local para desarrollo y un driver compatible con S3 configurado mediante variables de entorno.

## 3. Funciones sin conexión o incompletas

- **Flujo de creación/envío:** corregido en frontend. Guardar crea solo un borrador; enviar crea el borrador y luego envía su revisión vigente. El éxito depende de recibir un `ProposalRevisionResource` con estado `submitted`; si falla el envío, se conserva el borrador para reintentar sin duplicarlo.
- **Documentos de propuestas:** carga, consulta y descarga implementadas por revisión. Si falla el envío después de cargar el PDF, este permanece asociado al borrador; si falla la carga, se puede reintentar sobre el mismo borrador.
- **Edición y gestión de revisiones:** hay funciones de servicio para consultar/editar propuestas y listar/crear revisiones, pero no se encontraron llamadas desde las páginas. No hay método de frontend para consultar una revisión individual ni para la ruta de corrección disponible en Laravel.
- **Asignar una institución a una propuesta:** existe el endpoint administrativo, pero no se encontró servicio ni acción de interfaz correspondiente.
- **Demostración vs. backend:** al activar modo demo, algunas operaciones de evaluación usan fixtures y otras —por ejemplo activación/estado de proyecto— siguen llamando a Laravel. Puede producirse una vista con datos de demo y operaciones reales en el mismo módulo.

## 4. Endpoints existentes y correspondencia

| Funcionalidad | Rutas backend principales | Correspondencia frontend |
|---|---|---|
| Sesión | `POST /api/login`, `POST /api/logout`, `GET /api/me` | `authService`; conectado con Sanctum |
| Dashboard | `GET /api/dashboard` | `dashboardService`; conectado |
| Propuestas | `GET/POST /api/proposals`, `GET/PATCH /api/proposals/{proposal}`, `GET /status`, `GET/POST /revisions`, `GET /revisions/{revision}`, `POST /revisions/{revision}/submit`, `POST /submit` | `proposalService`; creación y envío conectados. Crear revisión, editar y consultar estado no tienen uso desde páginas. |
| Documentos de propuestas | `POST/GET /api/proposals/{proposal}/revisions/{revision}/documents`, `GET .../documents/{document}/download` | `proposalService`; carga multipart, listado y descarga autorizada conectados al formulario y detalle. |
| Evaluación y coordinación | `GET /evaluation-rubrics/active`; rutas `/evaluator/assignments...`; `/proposals/{proposal}/revisions/{revision}/assignments`, `/evaluations`, `/decisions`, más `DELETE /coordinator/assignments/{assignment}` | `evaluationService`; conectado, con fixtures en demo |
| Feedback y activación | `GET /proposals/{proposal}/feedback`, `GET /activation-readiness`, `POST /activate` | `evaluationService`; conectado |
| Proyectos y seguimiento | `/projects`, `/projects/{project}`, miembros, hitos, tareas e historial | `projectService`; conectado con `MilestoneDeliverables` |
| Evidencias | `GET /projects/{project}/evidences`, `POST /projects/{project}/tasks/{task}/evidences`, `GET /evidences/{evidence}/download` | `projectService`; conectado, incluye carga/descarga |
| Asistente IA | `/assistant/status`, `/conversations` (GET/POST), `/conversations/{conversation}` (GET/DELETE), `POST /assistant/chat` | `assistantService` y `useAssistant`; conectado |
| Administración | `/admin/users...`, `/admin/institutions...`, coordinadores e instituciones | Servicios de usuario e institución conectados. Sin correspondencia frontend para `PATCH /admin/proposals/{proposal}/institution`. |

Las rutas no enumeradas dentro de un grupo anterior —por ejemplo, `POST /revisions/{revision}/correction`— existen en Laravel, pero no tienen un flujo de interfaz/servicio correspondiente identificado.

## 5. Problemas detectados

1. **CORS depende del origen exacto:** `config/cors.php` usa `FRONTEND_URL` como lista permitida (por defecto `http://localhost:5173`), permite credenciales y los encabezados necesarios. En otro host/puerto o dominio de despliegue, el origen debe configurarse explícitamente; con cookies no puede sustituirse por `*`.
2. **Dominio stateful de Sanctum:** la configuración incorpora automáticamente los hosts/puertos de `FRONTEND_URL` a `sanctum.stateful`; el valor debe corresponder al origen exacto del frontend y la configuración cacheada debe renovarse al desplegar.
3. **Cookies en producción:** el cliente requiere cookies de sesión/XSRF. `SESSION_SECURE_COOKIE` ahora es `true` por defecto en producción, salvo que se fuerce explícitamente otro valor. Dominio de cookie, HTTPS y `SameSite` aún deben corresponder al esquema de dominios: Sanctum usa `SameSite=Lax`, así que frontend y API deben ser same-site para esta autenticación SPA. Los valores efectivos del entorno no se verificaron.
4. **Almacenamiento:** local y S3 compatible se configuran seleccionando `FILESYSTEM_DISK`; no se comprobó el almacenamiento persistente real del entorno de despliegue.
5. **Filtros redundantes/no aplicados en servidor:** `getProposals()` envía `userEmail` e `isCoordinator`; `ProposalController@index` no los lee. La autorización/visibilidad efectiva depende del usuario autenticado y sus roles; el servidor sí procesa `search` y `status`.
6. **Base de datos predeterminada:** SQLite es el valor predeterminado en el código, aunque PostgreSQL está definido. Confirmar que el entorno de despliegue selecciona `pgsql` antes de considerar validada la integración con PostgreSQL.

## 6. Orden recomendado de integración

1. Verificar `VITE_API_BASE_URL`, `FRONTEND_URL` y los parámetros de cookie/HTTPS para cada entorno; comprobar login, CSRF, `/api/me` y logout desde el origen real del frontend.
2. Configurar `FILESYSTEM_DISK` y verificar persistencia/permiso privado del almacenamiento elegido; configurar PostgreSQL separadamente mediante `DB_CONNECTION` y `DB_*`.
3. Cerrar los flujos de revisiones aún ausentes en la interfaz (detalle y corrección).
4. Completar la acción administrativa de asignación de institución y decidir si modo demo debe aislar también activación y demás operaciones actualmente reales.
5. Realizar pruebas de integración por rol para propuestas/documentos, evaluación, proyectos/evidencias y administración.
