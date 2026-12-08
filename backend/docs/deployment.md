# Configuración de despliegue

ResearchFlow configura la base de datos y el almacenamiento mediante Laravel y variables de entorno; no depende de un proveedor de hosting concreto.

## Desarrollo local

1. Copia `backend/.env.example` a `backend/.env` y configura `APP_KEY` y la base de datos local.
2. `DB_CONNECTION=pgsql` selecciona PostgreSQL; configura `DB_HOST`, `DB_PORT`, `DB_DATABASE`, `DB_USERNAME` y `DB_PASSWORD` para la instancia elegida. Esta configuración es independiente del proveedor de hosting.
3. Usa `FILESYSTEM_DISK=local` para guardar documentos de forma privada bajo `backend/storage/app/private`. La cuenta del proceso PHP debe poder escribir en `storage`.
4. Ejecuta las migraciones en la base vacía dedicada al entorno y arranca Laravel según `README.md`.

## Producción

- Define las variables de aplicación y conexión de base de datos en el mecanismo seguro de configuración del entorno de ejecución. No guardes valores de producción en `.env.example` ni en Git.
- Para almacenamiento local persistente, configura `FILESYSTEM_DISK=local` y proporciona un volumen durable y privado con permisos de escritura.
- Para un servicio compatible con S3, configura `FILESYSTEM_DISK=s3`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_DEFAULT_REGION` y `AWS_BUCKET`. `AWS_ENDPOINT` permite especificar un endpoint compatible; `AWS_URL` y `AWS_USE_PATH_STYLE_ENDPOINT` son opcionales según el servicio. No se fija URL, región, bucket ni credencial de proveedor en el código.
- Mantén el bucket y el disco privados. Las descargas de propuestas y evidencias se transmiten mediante rutas Laravel autenticadas; no se publican enlaces directos.
- El driver S3 de Flysystem está declarado como dependencia de Composer. Cambiar `FILESYSTEM_DISK` y las variables de entorno del disco no requiere modificar controladores ni servicios de negocio.
- PostgreSQL se configura independientemente del almacenamiento y del hosting mediante `DB_CONNECTION=pgsql` y sus variables `DB_*`.
- Revisa y aplica las migraciones aditivas del release con el procedimiento aprobado para el entorno. No uses una base con datos que se deban conservar como base de pruebas.

## Validación

- Ejecuta `php artisan test`; PHPUnit usa SQLite `:memory:`.
- Comprueba `php artisan route:list --path=api/proposals` y verifica con un usuario autorizado que la API liste metadatos y descargue el PDF sin exponer la ruta física.
- Verifica que el almacenamiento local sea durable en la configuración elegida o que el endpoint S3 y sus permisos estén disponibles antes de habilitar cargas.
