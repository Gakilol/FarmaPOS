# Interfaz del prototipo

La rama `prototipo` parte de `b7a5a18` (la versión de `main` disponible al iniciar el trabajo). Conserva los módulos, roles, endpoints, validaciones y modelos de datos de esa versión.

El siguiente trabajo propuesto está en [plan-ui-ux-prototipo.md](plan-ui-ux-prototipo.md).

## Aplicación del diseño aprobado

- Paleta compartida de verde profundo, marfil y menta; estados de oscuro conservados.
- Dashboard con resumen del periodo antes de los pendientes y módulos compactos. Los indicadores utilizan los datos existentes del servidor y muestran su periodo.
- Sin creación de citas ni atenciones ni bloque de agenda en el dashboard general. El acceso de podología lleva al resumen clínico y a pacientes.
- Alertas con prioridad escrita, iconos y recuperación ante un error de carga.
- Catálogo con encabezado y búsqueda centrados, presentación de pedido vacío e instrucciones de retiro desplegables. Conserva la búsqueda, categorías, stock, presentaciones, pago y seguimiento existentes.
- Encabezado con entrada breve y controles con respuesta sutil, respetando movimiento reducido.

La revisión del diseño aprobado usa datos aislados, sin conexión a la base de datos: roles ADMIN, DOCTOR y EMPLEADO, ausencia de creación clínica en el dashboard, navegación móvil y devolución del foco, temas claro y oscuro, filtros, cantidades y pago con pedido interceptado. Capturas: `outputs/prototipo-diseno-aprobado/`. No sustituye la validación integral con datos reales.

## Criterio visual

- Mantener el verde de FarmaPOS, superficies claras y el tema oscuro operativo.
- Dar prioridad a la lectura y a las acciones frecuentes: las tablas, precios y campos no se desplazan al interactuar.
- Usar transiciones de color de 150 ms, entrada de página de 180 ms y paneles de 200–250 ms. Las curvas se centralizan en `--ease-out` y `--ease-drawer`.
- Respetar `prefers-reduced-motion`; reservar el movimiento al encabezado del catálogo, paneles y pequeños indicadores de interacción.

## Cambios

- Acceso con presentación lateral en escritorio y formulario compacto en móvil; etiquetas, autocompletado, nombres accesibles y contraste de errores mejorados.
- Navegación con superficie propia, opción actual claramente marcada y panel móvil más rápido.
- Tablas con cabecera diferenciada, números tabulares y resaltado de la fila que contiene el foco.
- Formularios y controles con transiciones consistentes; ventanas limitadas al alto visible y desplazamiento interno.
- Catálogo con búsqueda, tipografía, tarjetas y presentación de precios refinadas. El mensaje de producto añadido ahora es visible y sigue anunciado a lectores de pantalla.
- Carrito desplazable en escritorio y en el flujo normal en móvil; formularios con controles de al menos 44 px. Enlace para saltar al contenido y preferencia de movimiento reducido.
- Iconos SVG locales en el catálogo, sin dependencias nuevas.

## Verificación

- TypeScript: sistema y catálogo.
- ESLint: sin errores; el sistema conserva advertencias heredadas.
- Compilaciones de producción con `npm run build -- --webpack`: sistema y catálogo.
- Pruebas de dominio: `test:dashboard`, `test:citas`, `test:ia-access`.
- Revisión de navegador a 1440 y 390 px: acceso, recuperación, registro, búsqueda y catálogo sin conexión; sin desbordamiento horizontal.
- Con respuestas simuladas y sin conexión a la base de datos: dashboard, tema oscuro, menú móvil, cierre con Escape y devolución del foco; filtro de existencias, cantidades del carrito, campos de pago y envío de pedido interceptado.

Las capturas locales están en `outputs/prototipo-ui/`. Las comprobaciones visuales no sustituyen una prueba completa de todos los módulos con datos reales. No se han publicado estos cambios ni ejecutado migraciones o pedidos reales.
