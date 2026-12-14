# FarmaPOS Catálogo

Sitio público independiente dentro del mismo repositorio. En Vercel usa el
directorio raíz `catalogo` y su propio proyecto. FarmaPOS conserva productos,
inventario, clientes, pedidos y ventas; este sitio solo llama al puente firmado
`/api/catalogo/bridge/*` entre servidores.

## Configuración

- `CATALOGO_SOURCE_URL`: URL de la instalación de FarmaPOS con el esquema
  del catálogo aplicado. En desarrollo, la plantilla apunta a `http://localhost:3000`.
  En Preview, usa la URL de tu instalación aislada de desarrollo.
- `CATALOGO_API_SECRET`: secreto aleatorio de al menos 32 caracteres, idéntico
  en ambos proyectos. Nunca se envía al navegador.
- Para conectar ambas vistas previas protegidas, FarmaPOS debe confiar solo en
  FarmaPOS Catálogo mediante Trusted Sources (`preview` a `preview`). El
  catálogo envía la identidad temporal de Vercel desde el servidor, además de
  la firma de API. No requiere una credencial permanente de bypass.
- En FarmaPOS, configurar también `DATABASE_URL`, `JWT_SECRET` y SMTP.
  Las vistas previas deben usar una base aislada y
  `ALLOW_PREVIEW_DATABASE_ACCESS=true` solo después de comprobarlo.
- Los avisos de reposición usan SMTP y `CRON_SECRET` en el proyecto de FarmaPOS.
  El trabajo programado revisa existencias una vez al día y envía un aviso por
  solicitud a cuentas con correo verificado.
- Las imágenes de productos se suben desde Administración > Catálogo con
  el almacén privado de Vercel Blob configurado en FarmaPOS. La tienda pública
  solo sirve las fotos de productos publicados.

Los productos comienzan sin publicar. Solo un administrador puede marcar
venta libre y publicación. El personal confirma stock y reserva por 24 horas;
el pago y la entrega se registran en FarmaPOS. Las compras anteriores aparecen
solo si existe una vinculación verificada con `Cliente` o se comprueba el recibo.
Esta etapa no consulta citas ni datos clínicos. Si no se puede consultar
FarmaPOS, el catálogo muestra un aviso de indisponibilidad sin productos ni
precios de ejemplo.

## Acceso y retiro

El pedido se puede enviar sin cuenta: solo se pide el nombre de quien retira.
La confirmación muestra el número del pedido y el total; el cliente debe guardarlo
y consultar con la farmacia antes de llegar. La reserva de 24 horas empieza cuando
el personal confirma el pedido. El cobro y la entrega funcionan sin crear un cliente.

En `/acceso` se puede crear una cuenta o entrar con correo y contraseña, sin depender
del envío de correos. Las cuentas anteriores conservan el acceso por código y pueden
crear una contraseña al verificarlo. El envío de códigos requiere SMTP disponible.
Registrarse no verifica el correo ni vincula automáticamente compras presenciales.
La cuenta muestra sus propias compras web; las compras presenciales requieren la
vinculación de identidad existente. Los invitados consultan sus pedidos desde
`/pedidos` con la cookie privada del navegador donde se crearon.

## Administración de la tienda

En Administración > Catálogo > Configurar tienda se pueden ordenar colecciones
de productos ya publicados, programar ofertas por presentación, moderar reseñas
de compras verificadas y configurar la dirección, el horario y el mapa de retiro.
Los datos de retiro aparecen en la confirmación y cuando el pedido está listo.

Para una base nueva de desarrollo, sigue la inicialización descrita en el
[README de FarmaPOS](../README.md) antes de iniciar el catálogo. En una
instalación existente, valida las migraciones en una copia de pruebas y
actualiza primero FarmaPOS y después el catálogo.
