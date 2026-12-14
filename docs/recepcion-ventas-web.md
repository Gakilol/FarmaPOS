# Recepción, pedidos y ventas web

- `RECEPCIONISTA` accede a `/citas`: agenda, registro básico de pacientes, reserva y cancelación de citas pendientes. Las consultas, expedientes, recetas, farmacia y administración quedan fuera de sus permisos. ADMIN y DOCTOR también pueden abrir la agenda.
- Usuarios y roles consulta los IDs de roles existentes; no depende de los números del seed.
- Los pedidos permiten elegir efectivo, tarjeta o transferencia para pagar al retirar. Los últimos cuatro dígitos y el titular son opcionales; si se informa uno, se requieren ambos. Se rechaza un número completo de tarjeta. Estos datos son una referencia y no procesan un cobro.
- Al cobrar y entregar, la venta guarda el canal WEB y el método realmente utilizado. El historial permite filtrar por canal y método, con importes y devoluciones separados. Retiro es una forma de entrega.
- Marcar listo guarda la fecha del aviso. El catálogo consulta cambios cada 15 segundos mientras está visible, y al volver a la página. Los invitados conservan seguimiento en una cookie privada del mismo navegador; las cuentas pueden consultar sus pedidos al iniciar sesión. El aviso se puede cerrar y desaparece cuando se entrega, cancela o vence el pedido. No es una notificación push con el navegador cerrado.
- Se retiraron Qué reponer y Lectura de facturas, sus pantallas y sus endpoints. Las alertas de stock llevan al inventario.

## Publicación

Antes de publicar los nuevos servidores, aplicar `20261026000000_recepcion_ventas_web` mediante el proceso habitual de migraciones. La migración agrega campos, crea el rol y clasifica como WEB las ventas anteriores vinculadas a pedidos. No crea una cuenta de recepción ni modifica contraseñas.

Después, publicar FarmaPOS y el catálogo para que ambas partes usen los nuevos campos y el seguimiento privado del invitado. Los invitados anteriores a esta versión no tienen la nueva cookie de seguimiento.

La migración fue validada con PostgreSQL temporal y con una copia de producción. Se aplicó a producción después de crear un respaldo, conservando los registros existentes.

El registro de pacientes y la reserva de citas usan formularios separados. Guardar un paciente lo selecciona inmediatamente en la cita, incluso si todavía no aparece en los resultados de búsqueda. Volver del registro conserva la fecha y la hora elegidas. Los campos compartidos tienen bordes visibles en ambos temas.

## Validación

- Tipos y compilación de FarmaPOS y catálogo.
- Pruebas existentes de IA, permisos, seguridad, caja, inventario y reportes.
- `scripts/test-recepcion-web.mjs`: permisos, pacientes, reservas concurrentes, validación y persistencia de tarjeta, propiedad de los avisos, cobro único, stock y filtros. Requiere `DATABASE_URL` local con nombre `farmapos_recepcion_test` y servidores en localhost:3000 / localhost:3001.
- `scripts/test-recepcion-web-browser.mjs`: usa los datos locales preparados por la prueba anterior y Playwright; valida la agenda, el horario de Nicaragua desde otra zona horaria, el aviso en vivo y el control de ventas, en escritorio y móvil.
- `scripts/test-citas-form-browser.mjs`: contraste de bordes y texto, tamaños de pantalla, ambos temas, registro con Enter, selección inmediata, conservación de datos ante errores y reserva posterior. Usa únicamente el servidor y los datos locales de prueba.
