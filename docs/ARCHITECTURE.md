# Arquitectura operativa

```text
Usuarios
   |
   v
Vercel (Next.js 16)
   |-- Proxy: filtro optimista de sesión y navegación
   |-- Route Handlers: autorización real y reglas de negocio
   |-- Dashboard agregado por rol: una consulta compacta por periodo
   |-- Instrumentación: errores estructurados y secretos redactados
   |-- Vercel Blob privado: adjuntos clínicos
   |
   v
Neon PostgreSQL
   |-- DATABASE_URL: conexión pooled de la aplicación
   |-- DATABASE_URL_UNPOOLED: migraciones controladas
   |-- Prisma: esquema, transacciones y migraciones

GitHub
   `-- código, revisiones y CI
```

## Límites de confianza

El navegador no es confiable. La interfaz puede ocultar acciones, pero cada Route Handler debe autenticar y autorizar de nuevo. `getCurrentUser()` verifica la firma JWT, consulta en Neon que el usuario siga activo y usa el rol actual. El `updatedAt` del usuario versiona la sesión y revoca tokens anteriores tras cambios de cuenta.

El portal de paciente es la única excepción pública de datos. Acepta exclusivamente un token opaco de 43 caracteres por `GET`/`HEAD`; la base conserva solo SHA-256, expiración y revocación. La respuesta no se almacena en caché.

Los adjuntos clínicos nunca usan el filesystem efímero de Vercel. La base guarda una clave opaca de Blob privado; la API autorizada transmite el objeto y registra el acceso.

El dashboard no descarga colecciones completas para calcular métricas en el navegador. `/api/dashboard/resumen` agrega ventas, inventario o actividad clínica dentro de Neon y entrega únicamente el contrato requerido por cada rol. Los empleados no reciben ingresos ni ganancia; los doctores reciben indicadores clínicos.

Los errores no controlados pasan por `instrumentation.ts`. El registro omite encabezados, parámetros de consulta y credenciales; los patrones que puedan contener URLs de PostgreSQL o secretos son redactados antes de enviarse a los logs de Vercel.

## Despliegue y datos

1. Un pull request ejecuta lint, TypeScript, pruebas de seguridad/dashboard y build.
2. Para desarrollo, inicializa una base vacía siguiendo el [README](../README.md).
3. Si despliegas tu propia instancia en Vercel, configura variables separadas para Preview y Production. Usa una base de desarrollo para Preview.
4. Antes de ejecutar el mantenimiento de una instancia, verifica un respaldo o punto de restauración y configura temporalmente su referencia.

Mientras Preview comparta variables de base de datos con Production, el proxy responde `503` de forma preventiva. Solo debe establecerse `ALLOW_PREVIEW_DATABASE_ACCESS=true` después de conectar Preview a una rama Neon aislada.

## Variables críticas

Consulta `.env.example`. `JWT_SECRET` requiere 32 bytes o más. `BLOB_READ_WRITE_TOKEN`/`BLOB_STORE_ID`, las URL de Neon y las claves de IA deben administrarse únicamente en los secretos de cada plataforma.
