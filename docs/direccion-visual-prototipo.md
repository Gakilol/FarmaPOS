# Dirección visual — FarmaPOS `prototipo`

## Acuerdo de diseño

Dar a todo FarmaPOS una imagen moderna, cálida y profesional, mantener el verde como sello de farmacia y comunicar cada tarea con claridad. La misma identidad une la herramienta del personal y el catálogo público; el ritmo y la densidad cambian según quién la usa.

## Qué debe sentirse

- **Confiable:** estados, existencias, importes y citas se leen con precisión.
- **Cercano:** los textos ayudan a avanzar y explican cómo corregir un problema.
- **Actual:** composición clara, tipografía legible, controles cuidados y movimiento breve.
- **Tranquilo:** color y animación destacan información relevante sin competir con la tarea.

## Lenguaje visual

- Conservar el verde de FarmaPOS para la identidad y las acciones principales. Acompañarlo con fondos neutros cálidos y superficies claras. El modo oscuro conserva los mismos significados y niveles de contraste.
- Reservar ámbar y rojo para advertencias y errores; el éxito se expresa en verde de forma distinguible del verde de marca.
- Usar una familia tipográfica legible, encabezados con carácter y números tabulares para precios, cantidades, fechas y métricas.
- Mantener una familia coherente de iconos. Usarlos para reconocer módulos y acciones, siempre con una etiqueta clara cuando la acción pueda prestarse a duda.
- Dar ritmo con espaciado consistente, divisiones sutiles y una profundidad contenida. Reservar las tarjetas para grupos de contenido que ganen con esa separación.
- Usar fotografía real disponible para productos publicados. Evitar imágenes, métricas y contenidos inventados.

## Cómo se aplica

| Superficie | Sensación | Jerarquía que tiene que funcionar |
|---|---|---|
| Inicio | Organiza la jornada | Pendientes del usuario, atajos propios de su rol y resumen legible. |
| Ventas y caja | Ágil y precisa | Escáner o búsqueda, líneas de venta, total y acción de confirmación. |
| Inventario y compras | Ordenada y preventiva | Alertas, producto, existencia, lote, vencimiento y revisión de factura. |
| Citas y clínica | Serena y temporal | Día, hora local, profesional, paciente y estado de la cita. |
| Administración | Clara y controlada | Filtros, alcance de cambios y confirmación de operaciones sensibles. |
| Catálogo público | Amable para explorar | Búsqueda, producto real, precio y presentación, disponibilidad y pedido. |
| Cuenta y seguimiento | Tranquila y confiable | Acceso, datos necesarios, confirmación y estado real del pedido. |

## Movimiento y estados

- Reservar transiciones cortas para abrir paneles, cambiar de vista y confirmar una acción. El contenido de operación diaria aparece sin demora.
- Dar respuesta puntual al agregar un producto, cambiar un filtro, guardar o completar un pedido.
- Usar estados de carga, vacío, error, deshabilitado y éxito con el mismo tono visual en todas las áreas, junto con el paso que la persona puede dar.
- Respetar movimiento reducido y evitar que un efecto desplace precios, horarios o tablas que las personas estén leyendo.

## Orden de diseño antes de implementar

1. Acordar esta dirección como base para escritorio, móvil y temas claro y oscuro.
2. Preparar una propuesta visual de la estructura común y del inicio adaptado a roles.
3. Diseñar una pantalla completa de venta y una página del catálogo con sus estados principales.
4. Revisar esas propuestas antes de ampliar el diseño a inventario, agenda clínica y administración.
5. Ajustar la guía y el [plan de mejora](plan-ui-ux-prototipo.md) a partir de tus comentarios; después, avanzar módulo por módulo.

## Límites acordados

La dirección describe el aspecto y la interacción. No altera permisos por rol, reglas de venta, validaciones, stock, datos clínicos ni estados de pedido. Los productos y datos que se muestran deben corresponder a FarmaPOS.

El dashboard general se dedica al resumen y a los pendientes. Por indicación del usuario, no incluye creación de citas, creación de atenciones ni el bloque de agenda ilustrativo del boceto; esas tareas permanecen en sus módulos.
