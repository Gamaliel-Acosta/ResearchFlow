# Asistente de ResearchFlow

## Estado

La infraestructura está integrada, pero el asistente permanece deshabilitado de forma predeterminada. No se realizaron solicitudes a servicios de IA ni se instalaron dependencias. Las respuestas reales solo se producen cuando el proveedor está habilitado y configurado en el backend.

Ya funciona:

- API autenticada para consultar estado y administrar conversaciones propias.
- Persistencia de conversaciones, mensajes y métricas de uso.
- Contrato de proveedor con adaptadores OpenAI y DeepSeek basados en el cliente HTTP de Laravel.
- Contexto acotado y filtrado por los roles, las políticas y los ámbitos institucionales existentes.
- Validación de mensajes, límite de solicitudes y errores controlados.
- Interfaz React para conversaciones, historial, carga, errores y estados del proveedor.

Todavía no está habilitado:

- Conexión real con OpenAI u otro proveedor.
- Streaming de respuestas.
- RAG, indexación, extracción de archivos, embeddings o búsqueda vectorial. Solo están definidos contratos preparatorios; no se debe considerar RAG funcional.

## Arquitectura

El controlador depende de `AIProviderManager` y del contrato `AIProviderInterface`; no contiene detalles de proveedor. `OpenAIProvider` y `DeepSeekProvider` implementan el mismo contrato, y la selección se hace con `AI_PROVIDER`. El proveedor utiliza el cliente HTTP incluido en Laravel; no se añadió una dependencia externa.

El flujo de un mensaje es:

1. Sanctum autentica la sesión y `session.version` comprueba su vigencia.
2. `SendMessageRequest` valida la longitud y el identificador de conversación.
3. El servidor comprueba que la conversación pertenezca al usuario.
4. `AssistantIntentClassifier` clasifica el mensaje en el backend. `ResearchFlowContextService` obtiene únicamente los registros y campos autorizados que necesita esa intención; después se comprueba la configuración del proveedor.
5. `AssistantPromptService` mantiene las instrucciones fijas separadas del contexto y del mensaje. `MessageService` añade historial únicamente de la conversación seleccionada: para intenciones académicas exige la misma intención y fuentes aún autorizadas; para intenciones generales o ambiguas permite turnos generales/ambiguos sin fuentes académicas.
6. Ambos proveedores reciben la misma lista de mensajes ya minimizada. Los errores se normalizan y no se devuelven claves ni cuerpos internos.
7. Mensaje de usuario, respuesta, referencias y registro de uso se guardan en una transacción; si falla la persistencia, una conversación nueva también se revierte.

La respuesta del modelo es contenido no confiable. No se exponen herramientas de escritura ni ejecución de SQL, y el modelo no puede realizar acciones académicas.

### Persistencia

La migración `2026_12_02_230000_create_ai_assistant_tables.php` añade:

- `ai_conversations`: propietario, título, proveedor y modelo.
- `ai_messages`: conversación, secuencia única por conversación, rol, contenido y metadatos de referencias.
- `ai_usage_logs`: proveedor, modelo, tokens, resultado y código de error.

Las claves API no se almacenan en la base de datos. El contenido de la conversación sí se persiste; los usuarios pueden eliminar sus conversaciones. La migración es reversible y no modifica tablas previas. Las pruebas la aplican en SQLite `:memory:` mediante `RefreshDatabase`; no se ejecutó contra una base de datos persistente. **Estado de despliegue: pendiente de ejecutar**.

## API

Todas las rutas requieren la sesión Sanctum autenticada y `session.version`. Los mensajes y la creación de conversaciones comparten el límite por usuario de `AI_RATE_LIMIT_PER_MINUTE`.

| Método | Ruta | Uso |
|---|---|---|
| `GET` | `/api/assistant/status` | Estado (`disabled`, `not_configured`, `configured` o `provider_unsupported`), proveedor, modelo, `provider_configured` y `connectivity_checked`. No prueba conectividad ni revela secretos. |
| `GET` | `/api/assistant/conversations` | Conversaciones del usuario actual. |
| `POST` | `/api/assistant/conversations` | Crea una conversación vacía; acepta `title` opcional y aplica límite por usuario. |
| `GET` | `/api/assistant/conversations/{id}` | Lee la conversación propia y hasta los 100 mensajes más recientes. |
| `DELETE` | `/api/assistant/conversations/{id}` | Elimina únicamente una conversación propia. |
| `POST` | `/api/assistant/chat` | Envía un mensaje; límites por usuario y global, una solicitud simultánea por usuario y un máximo global concurrente. |

`provider_configured` solo indica que existen los valores locales requeridos; `connectivity_checked` permanece `false` porque consultar el estado nunca llama al proveedor. El chat aplica `AI_GLOBAL_RATE_LIMIT_PER_MINUTE` además del límite por usuario; admite una solicitud simultánea por usuario y hasta `AI_GLOBAL_MAX_CONCURRENT_REQUESTS` en toda la aplicación. Si el almacén de caché no soporta bloqueos, el chat falla de forma cerrada sin contactar al proveedor.

Ejemplo de solicitud:

```json
{
  "conversation_id": "uuid-opcional",
  "message": "Resume el estado de mi propuesta."
}
```

La respuesta exitosa contiene `data.conversation` y los dos mensajes recién guardados en `data.messages`. Las referencias autorizadas, cuando existen, se devuelven en `metadata.sources` del mensaje del asistente. Los errores controlados del asistente/proveedor usan `error.code` y `error.message`; por ejemplo, `assistant_disabled`, `provider_not_configured` y `provider_request_failed`. Los errores de validación y de rate limit conservan el formato estándar JSON de Laravel.

## Contexto y autorización

El contexto se consulta dentro de Laravel. El modelo no obtiene conexión a PostgreSQL y no puede enviar consultas SQL.

- **General:** definiciones y explicaciones generales no consultan registros académicos. Puede incluirse el historial conversacional seguro de la conversación actual.
- **Ambigua o con varias categorías:** no se recuperan registros académicos; el asistente responde de forma general o pide precisión y puede usar el historial conversacional seguro de esa conversación.
- **Propuestas:** solo estado/revisión actual por defecto; la descripción se incorpora únicamente para solicitudes de resumen, y las decisiones solo para coordinadores que las piden explícitamente.
- **Evaluaciones:** resultados y comentarios son intenciones separadas. Un evaluador solo ve su asignación vigente; researcher/coordinator solo reciben evaluaciones enviadas de revisiones actuales permitidas por sus políticas.
- **Proyectos:** resumen, tareas, hitos y evidencias se consultan por separado. Los estudiantes requieren membresía activa y tareas asignadas; las evidencias siguen `ProjectEvidencePolicy`.
- **Administración:** solo consultas administrativas explícitas y únicamente conteos agregados para el rol admin.
- **Researcher:** propuestas propias, y evaluaciones enviadas que ya tienen una decisión del coordinador para la revisión actual; proyectos propios.
- **Student:** proyectos con membresía activa y tareas asignadas. Las evidencias pasan por `ProjectEvidencePolicy`: la evidencia confidencial requiere membresía activa y asignación a la tarea. La revocación elimina el acceso.
- **Evaluator:** solo revisiones actuales enviadas que tiene asignadas; su contexto de evaluación es el de sus propias asignaciones.
- **Coordinator:** propuestas, decisiones y evaluaciones de propuestas dentro de las instituciones activas asignadas, mediante `CoordinatorScopeService`.
- **Admin:** el rol por sí solo no habilita acceso a datos académicos o proyectos confidenciales; el contexto administrativo se limita a conteos agregados.
- **Multi-role:** combina los alcances de cada rol; no omite las restricciones de políticas, institución, membresía o clasificación.

La intención se deriva del mensaje recibido, nunca de un rol o categoría enviados por React. Si la intención no es inequívoca, prevalece la privacidad. El contexto es una proyección de campos autorizados, no la serialización de modelos; no expone IDs internos al proveedor, no incluye archivos ni contenido documental y tiene un máximo de 12 KB. Las preguntas generales o ambiguas no consultan ni adjuntan registros académicos, pero pueden conservar el hilo conversacional de la misma conversación cuando los mensajes anteriores también son generales/ambiguos y tienen `sources` vacío. Esto permite resolver referencias de seguimiento sin reutilizar contexto académico. El historial se envía en orden cronológico y respeta `AI_HISTORY_MESSAGES`; una conversación nueva no hereda mensajes de otra. Para intenciones académicas se conserva únicamente historial de la misma intención cuyas fuentes continúan autorizadas. Mensajes antiguos sin metadatos de fuentes válidos se excluyen. Los registros técnicos contienen intención, tipos y cantidades, proveedor, modelo, resultado y código de error; cuando hay respuesta HTTP también registran su estado y los tokens reportados por el proveedor. Nunca registran el texto académico, cuerpos de respuesta ni credenciales.

## Configuración de proveedores

No añadir credenciales al frontend, al repositorio ni a la base de datos. El asistente continúa deshabilitado (`AI_ENABLED=false`) hasta que se autorice el uso de un proveedor.

### Habilitar DeepSeek

1. Configurar en el entorno seguro del backend:

   ```env
   AI_ENABLED=false
   AI_PROVIDER=deepseek
   DEEPSEEK_API_KEY=<secreto-del-servidor>
   DEEPSEEK_BASE_URL=https://api.deepseek.com
   DEEPSEEK_MODEL=deepseek-flash
   AI_TIMEOUT=30
   AI_MAX_OUTPUT_TOKENS=1500
   ```

2. El modelo inicial es `deepseek-flash`; la alternativa documentada es `deepseek-v4-pro`. Seleccionar un modelo disponible para la cuenta. El endpoint implementado es `POST {DEEPSEEK_BASE_URL}/chat/completions`; el adaptador exige HTTPS y el host `api.deepseek.com`, y envía la API key como Bearer token.
3. La solicitud usa `messages` y `max_tokens` (no `max_completion_tokens`); `temperature` solo se incluye si `AI_TEMPERATURE` está definido y se valida entre 0 y 2. Streaming, herramientas y parámetros adicionales de DeepSeek no se envían.
4. Proteger la clave en el gestor de secretos del despliegue, confirmar la salida de red y revisar los límites y costos de la cuenta.
5. Refrescar la caché de configuración según el procedimiento de despliegue. Comprobar `GET /api/assistant/status`, que confirma configuración pero no conectividad.
6. Habilitar `AI_ENABLED=true` **al final**. La conexión real solo queda comprobada después de un envío autorizado, que puede generar consumo.

La construcción de la solicitud, los roles de mensajes, `max_tokens`, `temperature`, el contenido de respuesta y `usage.prompt_tokens`/`usage.completion_tokens` se verificaron contra la [documentación oficial de DeepSeek Chat Completions](https://api-docs.deepseek.com/api/create-chat-completion/). No se siguen redirecciones HTTP ni se envían `max_completion_tokens` o parámetros no compatibles.

### Límites de consumo y facturación

- `AI_RATE_LIMIT_PER_MINUTE` limita las solicitudes por usuario (predeterminado: 10/minuto); `AI_GLOBAL_RATE_LIMIT_PER_MINUTE` aplica un máximo compartido (predeterminado: 60/minuto); `AI_GLOBAL_MAX_CONCURRENT_REQUESTS` limita el chat a 10 solicitudes simultáneas globales por defecto y una por usuario. Estos controles usan el almacén de caché de Laravel, que debe ser compartido entre instancias para mantener límites globales correctos.
- `AI_MAX_OUTPUT_TOKENS`, `AI_MAX_MESSAGE_CHARS`, `AI_HISTORY_MESSAGES`, el límite de contexto de 12 KB y `AI_TIMEOUT` limitan el tamaño o duración de cada solicitud. No hay reintentos automáticos ni fallback a otro proveedor.
- Estos límites de Laravel controlan solicitudes, no representan un presupuesto monetario ni un límite de gasto global. En la [plataforma DeepSeek](https://platform.deepseek.com/), revisar periódicamente facturación, saldo y consumo y configurar cualquier límite o alerta que la cuenta tenga disponible. DeepSeek documenta su [consulta de saldo](https://api-docs.deepseek.com/api/get-user-balance/) y [precios](https://api-docs.deepseek.com/quick_start/pricing); la aplicación no llama a esos endpoints ni puede confirmar que exista un límite monetario configurado.

### Regresar a OpenAI

1. Deshabilitar temporalmente con `AI_ENABLED=false`.
2. Seleccionar `AI_PROVIDER=openai` y configurar `OPENAI_API_KEY` y `OPENAI_MODEL` en el entorno seguro del backend.
3. Elegir `OPENAI_TOKEN_LIMIT_PARAMETER` (`max_completion_tokens` o `max_tokens`) y activar `OPENAI_SUPPORTS_TEMPERATURE` solo si el modelo lo admite.
4. Refrescar la configuración, comprobar el estado y volver a establecer `AI_ENABLED=true` cuando se autorice.

Variables comunes adicionales: `AI_HISTORY_MESSAGES`, `AI_MAX_MESSAGE_CHARS`, `AI_RATE_LIMIT_PER_MINUTE`, `AI_GLOBAL_RATE_LIMIT_PER_MINUTE`, `AI_GLOBAL_MAX_CONCURRENT_REQUESTS`, `AI_TEMPERATURE`. El adaptador OpenAI conserva su endpoint oficial fijo y no sigue redirecciones. Los valores en `backend/.env.example` son plantillas.

## RAG y streaming

`DocumentTextExtractorInterface`, `DocumentChunkerInterface` y `AuthorizedDocumentRetrieverInterface` dejan puntos de extensión para ingestión, fragmentación y recuperación con autorización. No hay extracción, almacenamiento de fragmentos, embeddings, vector store ni citas documentales implementados. Streaming tampoco está implementado: la API actual es síncrona.

## Verificación

- `php artisan test tests/Feature/DeepSeekProviderTest.php tests/Feature/AIAssistantTest.php`: 59 pruebas y 253 aserciones aprobadas. Todas las peticiones HTTP a proveedores están simuladas.
- Pint focalizado, `npm run lint` y `npm run build` aprobados.
- Las pruebas usan SQLite `:memory:`; no se ejecutaron migraciones contra PostgreSQL persistente ni seeders.
- Se modificó únicamente `AI_PROVIDER` en el `.env` local, que continúa excluido de Git. La clave DeepSeek sigue pendiente y `AI_ENABLED=false`.
- No se realizaron llamadas reales a OpenAI ni DeepSeek.
