# Datos de demostración en producción

`ProductionDemoSeeder` está separado de los seeders locales y de testing. Solo se ejecuta en `production` cuando `ENABLE_DEMO_SEEDING=true`; el despliegue no lo ejecuta automáticamente. `DatabaseSeeder` siempre inicializa roles y rúbrica, mantiene los seeders académicos en local/testing y únicamente delega al seeder de producción con el opt-in habilitado.

## Datos generados

- Se reutilizan los cinco roles definidos en `Role::CODES`: `admin`, `coordinator`, `researcher`, `student` y `evaluator`. No se agregan roles nuevos.
- Se crean seis cuentas identificadas como demostración: una para cada rol y una segunda cuenta `evaluator` necesaria para cumplir la regla de activación que exige dos evaluadores favorables distintos.
- Se crea una institución identificable y se asigna a ella el coordinador de demostración.
- Se crean cinco propuestas ficticias con borrador, revisiones/historial, asignaciones pendientes y completadas, evaluaciones rubricadas, decisiones y escenarios previos a decisión.
- Una propuesta se activa mediante `ProjectActivationService` y solo después de cumplir las reglas reales. El proyecto obtiene membresías, hitos, tareas y actividad ficticia.
- No se crean archivos de evidencia, conversaciones de IA, mensajes ni registros de uso de IA.

## Variables requeridas

Configure todas las variables como Railway Variables. Cada correo debe ser único y usar el dominio reservado `example.com` (o un subdominio suyo); cada contraseña debe tener al menos 8 caracteres. Se permiten contraseñas iguales, aunque por seguridad se recomienda usar una distinta para cada cuenta. El seeder falla antes de escribir si falta una variable o si una credencial no es válida.

| Rol / cuenta | Correo | Contraseña |
|---|---|---|
| Administrador | `DEMO_ADMIN_EMAIL` | `DEMO_ADMIN_PASSWORD` |
| Coordinador | `DEMO_COORDINATOR_EMAIL` | `DEMO_COORDINATOR_PASSWORD` |
| Investigador | `DEMO_RESEARCHER_EMAIL` | `DEMO_RESEARCHER_PASSWORD` |
| Estudiante | `DEMO_STUDENT_EMAIL` | `DEMO_STUDENT_PASSWORD` |
| Evaluador 1 | `DEMO_EVALUATOR_EMAIL` | `DEMO_EVALUATOR_PASSWORD` |
| Evaluador 2 | `DEMO_SECONDARY_EVALUATOR_EMAIL` | `DEMO_SECONDARY_EVALUATOR_PASSWORD` |

`backend/.env.example` contiene los nombres y correos ilustrativos, pero no incluye contraseñas. Aunque el mínimo aceptado es de 8 caracteres, use contraseñas largas y aleatorias para producción y configúrelas directamente en Railway; no las copie a Git, tickets, logs ni documentación.

## Habilitar y ejecutar en Railway

1. Verifique que Railway esté conectado a la base PostgreSQL de producción correcta y que las migraciones ya estén aplicadas.
2. En **Project → Service → Variables**, configure los seis correos y seis contraseñas anteriores.
3. Configure `ENABLE_DEMO_SEEDING=true` solo durante la operación autorizada.
4. Abra una shell del servicio backend y, desde el directorio `backend`, ejecute:

   ```sh
   php artisan db:seed --class=ProductionDemoSeeder --force
   ```

5. Compruebe los mensajes de Artisan y los registros siguiendo la sección siguiente. El comando usa una transacción para los datos y revierte el lote si detecta un conflicto.
6. Cambie `ENABLE_DEMO_SEEDING=false` en Railway al terminar. El seeder de producción nunca se incluye en el comando de despliegue por defecto.

También se puede usar `php artisan db:seed --force` después de configurar el opt-in. En producción, `DatabaseSeeder` ejecutará los seeders generales y el de demostración solo si la autorización está activa.

## Comprobación

Desde una shell de Railway, consulte cantidades y relaciones sin mostrar contraseñas:

```sh
php artisan tinker --execute="dump(['demo_users' => \App\Models\User::where('name', 'like', 'Demostración ResearchFlow%')->count(), 'demo_institutions' => \App\Models\Institution::where('code', 'RF-PRODUCTION-DEMO')->count(), 'demo_proposals' => \App\Models\Proposal::where('metadata->demo', true)->count(), 'demo_projects' => \App\Models\Project::whereHas('proposal', fn (\$query) => \$query->where('metadata->demo', true))->count()]);"
```

Inicie sesión desde la interfaz o `POST /api/login` con el correo y la contraseña definidos para verificar cada cuenta. Consulte `GET /api/dashboard` para las estadísticas. Las credenciales y contraseñas no deben incluirse como argumentos de comandos, pues podrían quedar registradas en el historial del shell.

## Seguridad, límites e idempotencia

- La ejecución directa requiere `APP_ENV=production`, `ENABLE_DEMO_SEEDING=true` y todas las credenciales antes de iniciar la transacción.
- Las contraseñas se guardan usando el hash configurado por Laravel; nunca se imprimen ni registran.
- Los correos existentes solo se aceptan si nombre identificador, único rol esperado, estado activo y hash coinciden con la configuración. Si hay una discrepancia, el seeder aborta y no cambia la cuenta ni su contraseña.
- Las cuentas se crean únicamente para los roles del dominio existente. El rol `admin` conserva sus permisos actuales; por eso limita su uso a una cuenta controlada y protégela como una cuenta administrativa real.
- Los datos tienen identificadores estables y se insertan de forma idempotente. El seeder no elimina ni trunca datos ni actualiza usuarios, contraseñas, propuestas o proyectos existentes. Los nuevos registros se revierten juntos si se detecta un conflicto.
- No use esta función para datos sensibles, archivos reales, interacciones reales de IA ni evidencia confidencial.
- Las pruebas corren bajo `phpunit.xml` con SQLite en memoria; no las ejecute apuntando el entorno de pruebas a PostgreSQL de producción.

## Rotación y desactivación

El seeder no reemplaza contraseñas existentes. Para rotarlas, genere nuevas contraseñas en un gestor seguro y actualice Railway Variables; después realice el restablecimiento de contraseña de las cuentas de demostración mediante el flujo operativo autorizado de la aplicación (o el procedimiento administrativo auditado), y confirme el inicio de sesión antes de borrar la variable anterior. Una nueva ejecución del seeder con el nuevo secreto fallará mientras el hash guardado no coincida, deliberadamente.

Para impedir toda ejecución futura, establezca `ENABLE_DEMO_SEEDING=false` o elimine esa variable. No es necesario borrar las cuentas ni los datos existentes. Si desea retirarlos, hágalo mediante el procedimiento administrativo normal y con revisión/retención de datos; este seeder no ofrece una operación destructiva de limpieza.
