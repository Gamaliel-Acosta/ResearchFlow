# Revisión de integración del backend

## Alcance actual

ResearchFlow conserva Sanctum con sesiones, cookies y CSRF. Las rutas privadas exigen autenticación y cuentan activa; cambios de rol y desactivación de cuentas invalidan sesiones mediante `session_version`.

Los contratos vigentes describen los endpoints reales de administración, propuestas, revisiones, evaluaciones, decisiones, proyectos, membresías, planificación y evidencias. No existe un endpoint genérico para crear proyectos: estos se crean únicamente al activar una propuesta que satisface BR-01.

## Autorización académica

- Los investigadores solo gestionan sus propuestas y proyectos.
- Los coordinadores operan dentro de las instituciones que tienen asignadas y activas.
- Los estudiantes consultan proyectos mediante membresías activas y solo ven o actualizan el estado de sus tareas asignadas.
- Las evidencias se autorizan en cada consulta y descarga; las confidenciales de estudiantes requieren membresía activa y asignación a la tarea.
- `admin` no obtiene acceso académico por el rol administrativo por sí solo.
- Los cambios de membresía conservan periodos históricos y revocar una membresía invalida el acceso en peticiones posteriores.

Los detalles de autorización y rutas están en `roles-permissions.md` y en los contratos dentro de `docs/api/`.

## Reglas BR-01 y BR-02

BR-01 se revalida en el backend durante una transacción: revisión vigente enviada, dos evaluaciones enviadas favorables de evaluadores distintos, decisión más reciente favorable y ámbito institucional del coordinador. La activación registra actor y fecha; una restricción única impide crear más de un proyecto por propuesta.

BR-02 se aplica en Laravel a metadatos y descargas. Los archivos se guardan en almacenamiento privado y se transmiten solo por una ruta autenticada. La política conservadora de clasificación está documentada en `api/evidences-contract.md`.

## Verificación disponible

- Backend: `php artisan test` — 99 pruebas y 350 assertions exitosas con SQLite en memoria.
- Frontend: `npm run lint` y `npm run build` exitosos.
- Rutas: `php artisan route:list --path=api` registra los endpoints documentados.
- PostgreSQL: el servidor disponible reporta PostgreSQL 18.2, pero no se ejecutaron migraciones ni pruebas contra la base local habitual. Esa base contiene datos y el rol de aplicación no tiene permiso para crear una base aislada. Para probar PostgreSQL, un administrador debe aprovisionar una base de pruebas desechable y dar acceso al rol de pruebas; véase `../README.md`.

Estas verificaciones no sustituyen la prueba manual integral del flujo en navegador. No se modificó `.env`, no se publicó ningún cambio y se conservaron los commits preexistentes.
