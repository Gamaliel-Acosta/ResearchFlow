# ResearchFlow API

Backend Laravel 13 sobre PHP 8.4 y PostgreSQL 18. El SPA autentica con Laravel Sanctum mediante cookies/sesiones y CSRF; no utiliza JWT ni tokens personales.

## Preparación

Requisitos: PHP 8.4 con `pdo_pgsql`, Composer y PostgreSQL 18.

1. Instala dependencias:

   ```powershell
   composer install
   ```

2. Copia `.env.example` a `.env` y configura una base vacía dedicada a este entorno. No sustituyas ni migres una base que contenga información que se deba conservar.
3. Genera la clave y aplica migraciones:

   ```powershell
   Copy-Item .env.example .env
   php artisan key:generate
   php artisan migrate --seed
   ```

4. Ejecuta:

   ```powershell
   php artisan serve --host 127.0.0.1 --port 8000
   ```

No se crea un usuario administrador inicial. El procedimiento institucional debe provisionarlo. Los documentos de propuestas y evidencias se guardan en el disco privado configurado por `FILESYSTEM_DISK`; el valor local predeterminado usa `storage/app/private`. No publiques esos archivos mediante enlaces simbólicos. Para configurar almacenamiento local o compatible con S3 en despliegues, consulta `docs/deployment.md`.

## Pruebas

- Suite completa: `php artisan test`.
- Rutas: `php artisan route:list --path=api`.
- Estado de migraciones: `php artisan migrate:status`.
- PHPUnit usa SQLite `:memory:` mediante `phpunit.xml`; `RefreshDatabase` recrea el esquema de esa base efímera.

Para validar en PostgreSQL, un administrador debe aprovisionar una base de pruebas aislada y dar permisos al rol de pruebas. Configura únicamente el proceso de prueba con `DB_CONNECTION=pgsql` y `DB_DATABASE=<base_aislada>`. No uses la base local habitual: `RefreshDatabase` puede reconstruir el esquema de su conexión. La suite contiene pruebas de autorización y regresión BR-01/BR-02.

## API y seguridad

- Todas las rutas, excepto login, exigen `auth:sanctum`, usuario activo y `session_version` vigente.
- El SPA solicita `/sanctum/csrf-cookie`, luego `POST /api/login`, y conserva la cookie. CORS, dominio/stateful de Sanctum y atributos de cookie deben coincidir con el origen del frontend.
- Las policies Laravel validan propiedad, asignación, ámbito institucional, membresía, tarea y clasificación. Un `admin` sin rol/alcance académico aplicable no obtiene datos académicos.
- Los proyectos solo se crean en la activación transaccional BR-01. La descarga de evidencia pasa por una ruta autenticada; no se generan enlaces públicos.
- Los PDF de propuestas se asocian a una revisión y solo se consultan/descargan mediante rutas autenticadas y autorizadas.
- La clasificación de evidencia documentada para esta integración es: pública para usuarios con acceso al proyecto; interna para investigador responsable/coordinador autorizado; confidencial para esos roles y estudiantes con membresía activa asignados a la tarea.

## Contratos

- `docs/api/proposals-contract.md`
- `docs/api/evaluations-contract.md`
- `docs/api/projects-contract.md`
- `docs/api/memberships-contract.md`
- `docs/api/planning-contract.md`
- `docs/api/evidences-contract.md`
- `docs/roles-permissions.md`
- `docs/deployment.md`
