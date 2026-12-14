# Plan de mejora UI/UX — rama `prototipo`

## Meta

Hacer que el personal de farmacia, recepción y podología complete las tareas habituales con menos esfuerzo y menos dudas. Facilitar a los clientes la búsqueda y la solicitud de retiro desde el catálogo. Mantener el comportamiento, permisos y reglas del negocio existentes.

Este plan amplía la primera pasada visual ya hecha en [prototipo-ui.md](prototipo-ui.md): acceso, estructura común, controles compartidos y presentación inicial del catálogo. La [dirección visual](direccion-visual-prototipo.md) define el estilo acordado. Antes de implementar nuevos módulos se prepararán y revisarán propuestas visuales de la estructura común, el inicio, la venta y el catálogo.

## Orden propuesto

| Prioridad | Flujo | Pantallas y personas | Resultado esperado |
|---|---|---|---|
| 1 | Atender una venta | Nueva venta e historial; personal de farmacia | Encontrar el producto, escanearlo, ajustar la presentación, aplicar la operación y confirmar el total con claridad. |
| 2 | Mantener existencias | Inventario, compras y proveedores; farmacia y administración | Reconocer faltantes y vencimientos, revisar lotes y registrar una compra con menos saltos entre pantallas. |
| 3 | Coordinar atención clínica | Citas, pacientes, agenda y atenciones; podólogo y recepción | Ver el horario y su estado de inmediato, reservar una hora disponible y abrir el contexto del paciente sin perderse en la agenda. |
| 4 | Comprar desde el catálogo | Catálogo público, acceso y cuenta; clientes | Encontrar productos, entender disponibilidad y precio por presentación, enviar el pedido y seguir su estado. |
| 5 | Revisar resultados y administrar | Reportes, auditoría, usuarios, tienda y pedidos; administración | Entender datos y estados, filtrar resultados y encontrar acciones de gestión sin ambigüedad. |
| 6 | Cerrar brechas transversales | Todos los flujos anteriores; todos los roles | Unificar accesibilidad, temas, tamaños, estados de carga y respuesta en móvil. |

## Trabajo por etapa

### 1. Venta y caja

- Recorrer la venta completa con los métodos disponibles: búsqueda o escáner, selección de unidad, cliente, lote, descuentos o receta cuando aplique, pago y confirmación.
- Ordenar primero los elementos que el personal consulta en cada venta y reducir desplazamientos visuales entre selección de productos y resumen.
- Dar una señal visible al añadir o quitar un artículo. Mantener quietos el contenido de lectura, los importes y las tablas.
- Comprobar el carrito vacío, producto sin existencias, lectura no encontrada, datos inválidos, envío en curso, error y venta terminada.
- Revisar caja e historial para que estados, filtros, fechas y totales se reconozcan de forma consistente.

### 2. Inventario, compras y proveedores

- Agrupar las alertas por urgencia y dejar claro qué acción abre cada una.
- Hacer más fácil contrastar producto, existencia, lote y vencimiento. Mantener visibles código, unidades y demás datos que ya requiere el flujo.
- Revisar el camino de una compra: proveedor, factura, productos, lotes y confirmación. Separar visualmente los datos reconocidos automáticamente de los que necesitan revisión manual.
- Mejorar filtros, búsqueda, tablas largas y estados vacíos; conservar la información y acciones disponibles según el rol.

### 3. Agenda y atención clínica

- Revisar lista y calendario en escritorio, móvil y pantallas estrechas; hacer más legibles hora local, profesional, paciente y estado.
- Facilitar el cambio de día y periodo, la búsqueda y la apertura del detalle de una cita.
- Revisar reserva, reasignación, cambio de estado y cancelación con sus confirmaciones actuales.
- Enlazar visualmente la cita con el expediente y la atención del paciente, manteniendo los límites de acceso de recepción, podología y administración.

### 4. Catálogo y compra pública

- Ajustar búsqueda, filtros, orden, disponibilidad, precios por presentación y tarjetas cuando haya una lista real de productos.
- Mejorar el recorrido móvil desde el catálogo hasta el resumen del pedido sin ocultar costo, cantidad ni unidad seleccionada.
- Dar claridad a los campos de retiro y pago, a los datos opcionales de tarjeta y a la confirmación final.
- Unificar catálogo, acceso, cuenta e historial de pedidos, con estados de carga, error, lista vacía y pedido recibido.
- No mostrar productos inventados ni presentar la disponibilidad como confirmada antes de que el sistema la valide.

### 5. Reportes, IA y administración

- Mejorar lectura de periodos, cifras, tablas y gráficos en reportes; incluir títulos y descripciones que expliquen qué representa cada visual.
- Distinguir acciones habituales de operaciones sensibles en usuarios, categorías, descuentos, auditoría y catálogo administrativo.
- Ordenar el espacio del asistente para diferenciar conversaciones, contexto, respuestas, acciones disponibles y errores.
- Verificar que los módulos y la información cambien de acuerdo con los permisos actuales del usuario.

### 6. Acabado común

- Revisar foco visible, orden de teclado, etiquetas, contraste y nombres accesibles.
- Revisar escritorio, tablet y móvil, además de tema claro y oscuro.
- Completar estados de carga, vacío, error, deshabilitado y éxito en las rutas principales.
- Aplicar movimiento solo cuando aclare un cambio o responda a una acción; respetar movimiento reducido y mantener instantáneas las acciones que el personal repite continuamente.
- Eliminar estilos locales que contradigan los componentes compartidos, solo después de comprobar el efecto en las pantallas que los usan.

## Cómo ejecutar el plan

1. Trabajar un flujo completo a la vez y revisar primero las páginas y componentes que ya lo implementan.
2. Registrar el recorrido actual, los estados y los permisos de cada rol antes de mover controles.
3. Corregir la jerarquía y los estados del flujo; luego ajustar el acabado visual y el movimiento.
4. Volver a recorrer las mismas acciones con teclado, mouse y pantalla táctil donde corresponda.
5. Completar una etapa cuando se entiende la acción principal a primera vista, los errores indican cómo recuperarse, las pantallas se adaptan a anchos de 390, 768 y 1440 px y no se han cambiado reglas ni permisos.
6. Comparar la rama con la base acordada antes de incorporar cambios fuera del prototipo.

## Ideas adicionales para considerar

- Accesos rápidos de teclado para búsqueda y tareas repetidas de venta, solo después de verificar que no interfieran con los escáneres ni con lectores de pantalla.
- Búsqueda común de módulos para personal que navega entre inventario, pacientes y ventas.
- Filtros recordados por página para tareas repetidas, con un control claro para restablecerlos.
- Vista compacta para listas densas y una vista más amplia para revisar cada registro en móvil.
- Resumen inicial adaptado al rol: recepción ve agenda, farmacia ve pendientes de tienda e inventario, y podología ve su jornada clínica.
- Recorrido guiado y breve para usuarios nuevos, pospuesto hasta que los flujos existentes estén claros.

Las ideas adicionales son opciones posteriores. Primero conviene observar cuáles se ajustan al trabajo diario del personal y evitar sumar controles que dificulten las tareas principales.

## Límites

- Este es un plan de interfaz y experiencia. Cambios de API, permisos, datos, procesos de venta o reglas de negocio requieren una necesidad concreta y su propia revisión.
- La interfaz debe seguir reflejando el resultado real del servidor, en especial para stock, pedidos, pagos y estados clínicos.
- Completar el plan requiere revisar cada flujo con datos representativos y considerar a las personas que realizan esas tareas a diario.
