# Contrato API - Evidencias y BR-02

## BR-02 y clasificación confirmada

La política de esta versión fue elegida para esta integración como regla conservadora:

- `public`: usuarios autenticados que ya tienen acceso al proyecto; para estudiantes se requiere membresía activa.
- `internal`: investigador responsable y coordinadores con ámbito institucional activo.
- `confidential`: investigador responsable y coordinadores autorizados; para estudiantes, además de membresía activa, la tarea de la evidencia debe estar asignada a ese estudiante.
- La membresía se consulta en tiempo real para cada lectura, descarga y carga. Revocarla elimina inmediatamente el acceso estudiantil.
- El rol `admin`, por sí solo, no concede alcance académico ni acceso a archivos.

Una evidencia pertenece a un proyecto y a una tarea del mismo proyecto. Cada carga crea un registro nuevo; las entregas anteriores permanecen en el historial.

## Cargar y consultar

- `GET /api/projects/{project}/evidences`
  - Actor con acceso al proyecto.
  - Respuesta `200`: solo metadatos que ese actor puede consultar, filtrados por clasificación.
- `POST /api/projects/{project}/tasks/{task}/evidences`
  - Responsable/coordinador autorizado o estudiante asignado a la tarea con membresía activa; proyecto activo.
  - `multipart/form-data`: `file` obligatorio, `description` opcional (máx. 5000 caracteres), `classification` requerido (`public`, `internal`, `confidential`).
  - Máximo 20 MB. Extensiones/contenidos permitidos: PDF, DOC/DOCX, XLS/XLSX, PPT/PPTX, PNG/JPG/JPEG, TXT y CSV.
  - Las cargas estudiantiles deben usar `confidential`; el backend rechaza otras clasificaciones.
  - Respuesta `201`: metadatos, nombre original saneado, MIME detectado, tamaño, SHA-256, actor y fecha. Nunca incluye `storage_path` ni URL de almacenamiento.

## Descargar

- `GET /api/evidences/{evidence}/download`
- Permisos: la misma política de clasificación y alcance que para consultar sus metadatos.
- El archivo se transmite por una ruta autenticada, como adjunto, con `Cache-Control: private, no-store` y `X-Content-Type-Options: nosniff`.
- No se emiten enlaces públicos ni URLs temporales del proveedor de almacenamiento.
- Si el archivo no existe, la API responde `404`; la aplicación no devuelve una descarga vacía como éxito.

## Almacenamiento y auditoría

Los archivos se guardan en el disco privado seleccionado por `FILESYSTEM_DISK`; en desarrollo local usa `local` (`storage/app/private`) y también puede configurarse un disco compatible con S3. Los controladores usan Laravel Storage y guardan el nombre del disco junto a la ruta privada. La ruta y el disco nunca se serializan al cliente. `project_evidences` registra tarea, proyecto, clasificador, archivo, tamaño, hash, actor, descripción y fecha.

## Pruebas de regresión BR-02

`tests/Feature/ProjectModuleTest.php` comprueba descarga autorizada para estudiante asignado con membresía activa, denegación para estudiante no asignado, denegación de clasificación pública en cargas estudiantiles, ausencia de `storage_path`/URL en la API y denegación inmediata después de revocar la membresía.
