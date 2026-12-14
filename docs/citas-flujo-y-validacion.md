# Flujo de citas adaptado a FarmaPOS

Fecha de revisión: 26 de octubre de 2026.

> Actualización del 27 de octubre: las reglas de duración e intervalos de este documento se sustituyen por hora única y selección de podólogo. Véase [Agenda y servicios](agenda-y-servicios.md) para el comportamiento y la migración actuales.

## Referencia revisada

Se revisó el proyecto local `E:\Proyectos UNI\Sistema-de-Gestion-de-Citas`, especialmente:

- `components/appointments/AppointmentCreatedConfirmation.tsx`
- `components/appointments/AppointmentDetailsSheet.tsx`
- `app/api/citas/route.ts` y `app/api/citas/[id]/route.ts`
- `lib/whatsapp.ts`, `lib/calendar-event.ts`
- `app/api/citas/[id]/calendario/route.ts`
- `lib/appointments/appointment-status-automation.ts`
- `lib/appointments/appointment-schedule-change.ts`

## Funciones incorporadas

| Función | Adaptación en FarmaPOS |
| --- | --- |
| Confirmación de creación | Diálogo con paciente, fecha, hora, duración, estado y acceso a edición. Disponible desde Citas y Clínica. |
| Edición | Paciente, fecha, hora, duración y motivo. La fecha se interpreta y muestra en Nicaragua, independientemente del navegador. |
| Reprogramación | Cambiar horario o duración guarda `REPROGRAMADA`, verifica disponibilidad e invalida enlaces de calendario anteriores. |
| Estados | Pendiente, confirmada, en atención, completada, cancelada, no asistió y reprogramada. |
| Avisos | Cita creada, confirmación, recordatorio, próxima hora, cancelación y nuevo horario. |
| WhatsApp | Enlace `wa.me` con mensaje preparado. Requiere teléfono válido y consentimiento registrado. El usuario revisa y envía en WhatsApp. |
| Seguimiento de WhatsApp | Auditoría de preparación y última preparación visible. No se confunde abrir WhatsApp con haber enviado o entregado un mensaje. |
| Calendario | Google Calendar, enlace compartible y descarga ICS para Apple/Outlook con aviso una hora antes. |
| Agenda | Filtros para todos los estados y sección de citas en la próxima hora. |
| Recordatorios existentes | Incluyen estados activos y enlazan a la agenda. Se conservan los canales integrados existentes; las citas vencidas requieren revisión antes de enviar. |
| Resumen clínico | Distribución de los siete estados y límites del día en Nicaragua. |

## Reglas de adaptación

- La agenda de FarmaPOS es compartida. La disponibilidad considera intervalos completos, incluida la duración, y una misma transacción protege reservas, ediciones y cierre clínico.
- Dos horarios contiguos son válidos. Las citas canceladas y las de inasistencia liberan el intervalo; las completadas conservan la ocupación histórica.
- La duración inicial para citas existentes es de 30 minutos. Es un valor por defecto para compatibilidad, no una medición histórica.
- Las citas cerradas admiten correcciones de notas; no permiten cambiar paciente, horario ni estado.
- El formulario envía la revisión de la cita (`updatedAt`) para detectar ediciones simultáneas.
- ADMIN y DOCTOR pueden gestionar la atención; RECEPCIONISTA puede crear, editar, confirmar, cancelar y registrar inasistencia. EMPLEADO conserva su ámbito de farmacia y no accede a estas citas.
- El proyecto de referencia calcula algunos estados por horario. En FarmaPOS no se marca automáticamente una atención como realizada por el paso del tiempo. La cita se completa al guardar la atención SOAP o por una acción del personal autorizado.
- Los enlaces de calendario usan firma y audiencia separada de la sesión, caducan e invalidan revisiones anteriores. La vista pública y el archivo ICS no exponen nombre, teléfono, cédula, motivo ni expediente clínico.
- No hay envío nuevo de WhatsApp en segundo plano. El sistema prepara el mensaje y el envío se confirma en WhatsApp, como en el proyecto de referencia. Los proveedores de comunicación existentes siguen disponibles donde estén configurados.
- Reprogramar invalida el enlace anterior; una cita ya importada en un calendario externo no se actualiza automáticamente. El paciente debe utilizar el nuevo enlace.

## Validación realizada

- Compilación de producción y comprobación de tipos: correctas.
- Pruebas de integración con PostgreSQL y servidor locales: 55 comprobaciones correctas.
- Pruebas de navegador sobre la compilación de producción: 70 comprobaciones correctas, sin errores de ejecución.
- Tamaños comprobados: escritorio 1440×1000, móvil 390×844, horizontal 812×375 y móvil en modo oscuro.
- Se utilizó la zona `Asia/Tokyo` en el navegador para verificar que reserva, edición y calendario conservan el horario de Nicaragua.
- Se comprobó el ancho interno del diálogo después de corregir el desbordamiento causado por enlaces largos.
- Pruebas de dominio de citas y límites de rutas públicas: correctas.
- Suite existente de IA: 50 pruebas correctas.
- ESLint sobre los archivos revisados: sin errores; mantiene advertencias en archivos existentes.
- La migración se ejecutó en una base local aislada: conservó las 8 citas anteriores y asignó la duración por defecto.
- No se enviaron mensajes externos ni se modificó la base de producción durante las pruebas.

Las capturas están en `outputs/citas-lifecycle/`; el resultado estructurado del navegador está en `outputs/citas-lifecycle/browser-results.json`.

## Ejecución de las pruebas

- `npm run test:citas`: reglas de fechas, intervalos, estados, mensajes y rutas públicas.
- `npm run test:citas-integration`: requiere `DATABASE_URL` local apuntando exclusivamente a `farmapos_recepcion_test` y `TEST_SOURCE_URL` local. Crea datos y sesiones de prueba.
- `npm run test:citas-browser`: consume `tmp/citas-lifecycle-fixture.json`, generado por la integración. Requiere Playwright disponible, opcionalmente mediante `PLAYWRIGHT_MODULE`, y Edge o `PLAYWRIGHT_CHANNEL`.
- Para evitar recargas del servidor de desarrollo durante capturas, ejecutar la verificación final con `next build` y `next start` contra la base local.

## Publicación pendiente

Los cambios están en el proyecto local. No se realizó commit, push ni despliegue.

Antes de publicar debe aplicarse la migración `prisma/migrations/20261026120000_citas_duracion/migration.sql` mediante el procedimiento de migraciones del entorno. Añade únicamente `Cita.duracion` con valor por defecto 30 y una restricción de 5 a 480 minutos. La aplicación nueva necesita esa columna.

El cliente Prisma local ya está regenerado. El entorno publicado debe conservar una `JWT_SECRET` válida y estable para las sesiones y los enlaces de calendario. La publicación requiere una comprobación posterior del flujo real en ese entorno.
