# Política de seguridad

Este repositorio procesa inventario, identidad y datos clínicos. No deben publicarse datos reales, respaldos, credenciales, tokens, archivos de pacientes ni variables de entorno.

## Reporte responsable

Reporta una vulnerabilidad mediante un aviso privado de seguridad de GitHub. No abras un issue público con datos de pacientes, secretos o pasos de explotación contra producción.

Incluye el componente afectado, impacto, pasos mínimos para reproducirlo y una propuesta de mitigación si está disponible. No extraigas ni conserves datos reales durante la validación.

## Controles operativos

- GitHub es la fuente del código y exige revisión/CI antes de integrar a `main`.
- Vercel ejecuta la aplicación; los secretos se administran por ambiente y nunca se copian al repositorio.
- Neon aloja PostgreSQL. La aplicación usa la conexión pooled; las migraciones usan la conexión directa.
- Los archivos clínicos se guardan como objetos privados en Vercel Blob y solo se descargan tras autorización de la API.
- Las operaciones destructivas permanecen deshabilitadas hasta verificar un respaldo durable de Neon.
- Las pruebas destructivas solo pueden ejecutarse en una rama Neon desechable con autorización explícita.

## Respuesta a incidentes

Ante exposición de un secreto o respaldo: restringe acceso, rota credenciales y tokens, revisa accesos, conserva evidencia, notifica al responsable de datos y evalúa reescribir el historial. Borrar el archivo del último commit no elimina copias históricas.
