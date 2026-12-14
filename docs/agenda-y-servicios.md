# Agenda por podólogo y catálogo de servicios

Actualización: 27 de octubre de 2026. Esta revisión sustituye las reglas de intervalos y duración de citas descritas en `citas-flujo-y-validacion.md`.

## Comportamiento

- Citas ofrece lista y calendario por día, tres días o semana, navegación de fechas y hora actual de Nicaragua.
- La lista permite consultar activas, hoy, mañana, semana natural de lunes a domingo, mes, historial y todas. Historial reúne citas completadas, canceladas y de inasistencia.
- La búsqueda incluye paciente, teléfono, motivo y podólogo. Los filtros de estado y profesional funcionan en las dos vistas. Doctor dispone además de «Mi agenda».
- Reservar desde una celda conserva la fecha y hora de esa celda y el podólogo filtrado. Registrar un paciente sigue siendo un paso separado que conserva la reserva.
- Al guardar aparece una confirmación con paciente, fecha, horario único y podólogo, además de calendario, WhatsApp, copiar información/enlace y edición. Los avisos y la descarga adicional se despliegan bajo «Ver mensaje y avisos».
- En el calendario la tarjeta compacta muestra nombre y hora. El doble clic con ratón abre los detalles; en pantalla táctil basta un toque. Enter y Espacio también abren la cita y Escape devuelve el foco al botón de origen. El nombre del paciente en las listas ofrece los mismos accesos y se conserva el botón «Ver cita y avisos».
- Los detalles ofrecen «Preparar recordatorio», que muestra el mensaje antes de abrir WhatsApp. Las citas completadas mantienen consulta, copia de información y corrección de notas; los avisos de reserva y recordatorio respetan las reglas existentes de estado y fecha.
- Una cita tiene una hora de inicio y un podólogo. Reservar a las 15:00 guarda las 15:00 de Nicaragua, independientemente de la zona del navegador. El formulario no ofrece duración ni hora final.
- Solo se pueden elegir usuarios activos, no eliminados y con rol `DOCTOR`. El directorio `/api/agenda/podologos` devuelve únicamente identificador y nombre; recepción puede consultarlo sin obtener acceso a gestión de usuarios.
- Se rechazan dos citas del mismo podólogo en el mismo minuto. Otro podólogo puede reservar ese minuto; el mismo profesional puede reservar otro minuto. Cancelación e inasistencia liberan la hora. Las solicitudes simultáneas utilizan la misma transacción y bloqueo que el cierre clínico.
- Cambiar la hora o el podólogo marca la cita como reprogramada y renueva la revisión. Las citas cerradas solo admiten correcciones de notas. Los avisos incluyen al podólogo y no indican duración.
- El archivo ICS incluye inicio y recordatorio sin `DTEND` ni `DURATION`. El enlace de Google Calendar envía la misma marca de inicio y fin. La vista pública conserva la privacidad del paciente.
- Servicios ofrece tarjetas y tabla, filtros todos/activos/inactivos, búsqueda por nombre o descripción y las operaciones existentes de creación, edición, activación y eliminación según el rol. Se usan los colores de FarmaPOS en ambos temas.
- La duración aproximada de un tratamiento se conserva en el catálogo como información del servicio; no define un intervalo para reservar citas. No se agregaron categorías ni se reclasificaron servicios existentes.

## Datos y publicación

La migración `20261027100000_citas_podologo_hora` añade `Cita.idPodologo` opcional, su relación con `Usuario` y un índice por podólogo y fecha. Las citas anteriores quedan sin asignar y conservan fecha, estado, paciente y duración histórica. Las nuevas reservas guardan `duracion=0` por compatibilidad con la columna existente, cuyo límite se ajusta para admitir ese valor.

El contrato de creación exige `idPodologo`. Los formularios de Citas y Atención clínica usan el mismo componente. Los clientes anteriores que envíen duración deben actualizarse.

La migración se probó en la base local aislada `farmapos_recepcion_test`: se conservaron las 32 citas que existían antes de aplicarla. Para publicar una versión que incluya estos cambios, aplicar las migraciones pendientes mediante el procedimiento del entorno y regenerar el cliente Prisma.

## Comprobaciones

- Integración de ciclo de citas: 55 comprobaciones.
- Integración por podólogo: 38 comprobaciones de permisos, concurrencia, persistencia, reprogramación y calendarios sin hora final.
- Navegador del ciclo de citas: 78 comprobaciones, repetidas correctamente sobre la compilación final de producción local.
- Navegador de agenda y servicios: 131 comprobaciones.
- Nuevas ventanas y apertura desde paciente: 137 comprobaciones en claro/oscuro y escritorio/móvil/horizontal, con copias, recordatorio, edición, cita completada y retorno del foco. Se repitieron correctamente sobre la versión compilada de producción local.
- Formulario de pacientes y reserva: 170 comprobaciones, incluidos contraste, alta con Enter, conservación del formulario y reserva real.
- Temas claro y oscuro, pantallas de 375×812, 812×375 y escritorio. Navegador en `Asia/Tokyo` o `Europe/Madrid` para verificar que se conserva la hora de Nicaragua.
- Pruebas de dominio, límites de seguridad y permisos de IA correctas. Revisión de tipos y compilación de producción correctas.

Las capturas están en `outputs/agenda/`, `outputs/citas-form/` y `outputs/citas-lifecycle/`. Todos los datos creados en estas pruebas pertenecen a la base local; no se enviaron mensajes externos.

Las vistas finales de la compilación están en `outputs/agenda/vista-final-agenda-dark.png`, `vista-final-agenda-light.png`, `vista-final-servicios-dark.png` y `vista-final-servicios-light.png`.

Las capturas de confirmación y detalles están en `outputs/citas-ventanas/`; `browser-results.json` contiene el resultado de su prueba de navegador.

## Repetir las pruebas

1. Iniciar FarmaPOS con la base local `farmapos_recepcion_test` y una clave de sesión de pruebas.
2. Aplicar/verificar la migración local con `node scripts/test-agenda-migration.mjs`.
3. Ejecutar `npm run test:citas-integration` con `TEST_SOURCE_URL` apuntando al servidor local. Genera el fixture de sesiones de pruebas.
4. Ejecutar `npm run test:agenda-integration`, que genera el fixture para la agenda.
5. Ejecutar `npm run test:citas-browser` y `npm run test:agenda-browser` con Playwright disponible mediante `PLAYWRIGHT_MODULE`, si no está instalado en el proyecto. Se usa Edge por defecto.
6. `npm run test:citas-form-browser` utiliza además el fixture local de recepción generado por la suite de recepción existente.
7. `npm run test:citas-windows-browser` verifica la confirmación y los detalles usando el fixture del ciclo de citas.

Los scripts rechazan servidores o bases que no sean los locales de pruebas.
