# Organización por módulos y referencias de interfaz

Revisión: 25 de octubre de 2026.

## Alcance aplicado

- Trabajo diario: inicio, venta, caja, historial de ventas, pedidos web, clientes y recordatorios.
- Podología: atención, resumen clínico, pacientes, resumen compartible y servicios.
- Inventario: productos, existencias y lotes, proveedores y compras.
- Inteligencia artificial: asistente; alertas, reposición y lectura de facturas solo para administración.
- Configuración: reportes, usuarios, auditoría y catálogos administrativos.

Los módulos se filtran por rol. EMPLEADO sigue siendo el rol compartido por vendedor y cajero, según la decisión del usuario. La navegación conserva el alcance existente; no agrega permisos administrativos a empleados.

## Referencias consultadas

| Fuente | Evidencia pública | Aplicación en FarmaPOS |
| --- | --- | --- |
| [RichestSoft: sistemas de gestión de farmacias](https://richestsoft.com/es/blog/existing-system-of-pharmacy-management-system/) | Panorama de productos y énfasis en navegación comprensible y flujos integrados. | Punto de partida de la investigación; se contrastó con páginas de fabricantes. |
| [PrimeRx](https://www.primerx.io/primerx-software) | Describe un dashboard de lectura rápida y organización de tareas diarias, semanales y mensuales. | Accesos por módulo y jerarquía clara entre trabajo diario y análisis. |
| [PioneerRx](https://www.pioneerrx.com/pharmacy-software) | Describe tareas pendientes en el dashboard y permisos por empleado. | Mantener el centro operativo y mostrar navegación y ayuda acordes al rol. |
| [Cliniko: agenda](https://www.cliniko.com/features/appointments/) | Captura pública de la aplicación con navegación lateral por áreas, agenda central y controles contextuales; documenta vistas flexibles y uso móvil. | Separar podología del resto, mantener contexto de navegación y usar un panel móvil accesible. |

Estas son referencias públicas de producto y una captura promocional; no se accedió a cuentas privadas ni se auditó el funcionamiento interno de esos servicios. No se atribuye un framework frontend sin evidencia. La paleta verde y los componentes propios de FarmaPOS se conservaron.

## Decisiones visuales

Navegación de 256 px, agrupación explícita y enlaces subordinados con una guía vertical. El enlace activo usa contraste verde y `aria-current`. El menú se desplaza dentro de la altura disponible y conserva visible la cuenta. En móvil se usa el diálogo existente con manejo de foco y cierre con Escape.

Inicio permanece visible fuera de los grupos. Los módulos comienzan plegados salvo el que contiene la página activa, para mantener visibles las cinco áreas en una pantalla de escritorio de 1280 × 720.

El inicio muestra accesos al mismo mapa de módulos, filtrado por rol. El asistente usa el verde del sistema, explica el alcance de la cuenta y ofrece únicamente consultas autorizadas. La lectura de Excel se carga cuando el administrador adjunta un archivo.

## Permisos del asistente

| Rol | Alcance |
| --- | --- |
| ADMIN | Todas las herramientas implementadas, datos financieros y clínicos, recomendaciones e importaciones. |
| DOCTOR | Búsqueda de pacientes, historial clínico y condiciones frecuentes. Sin herramientas de farmacia ni finanzas. |
| EMPLEADO | Productos, precios de venta, existencias, lotes, vencimientos y rotación sin importes financieros. Sin pacientes, costos, auditoría o compras. |
| Desconocido | Sin acceso. |

El servidor resuelve el rol desde la cuenta vigente. La lista de herramientas enviada al proveedor y el ejecutor comparten la matriz de permisos. Las instrucciones de sistema usan el campo dedicado del proveedor. Los intentos denegados cuentan para el límite de tres llamadas.

Los mensajes nuevos reciben un alcance asignado por el servidor. Para roles no administrativos, los chats antiguos sin alcance verificable o de otro rol permanecen guardados pero no se muestran. No hay migración ni eliminación de conversaciones. Los chats siguen siendo privados por usuario, incluido ADMIN.

## Verificación reproducible

- `npm test`: permisos, esquemas, interpretación de consultas y FEFO.
- `npm run test:ia-access`: aislamiento de roles, navegación y visibilidad de conversaciones.
- `npm run test:ia-integration`: rutas reales con autenticación, base de datos y proveedor simulados; valida denegación previa a consultas, filtro de costos, herramientas publicadas e intentos de cambio de rol.
- `npm run typecheck`, `npm run lint -- --quiet` y `npm run build -- --webpack`: completados sin errores.

Las 50 comprobaciones existentes y las nuevas suites de acceso e integración pasaron. Se revisaron las vistas de ADMIN, DOCTOR y EMPLEADO, además del menú móvil a 390 px y su cierre con Escape y retorno de foco. Las capturas están en `outputs/modulos-ia-2026-10-25/`.

La revisión visual local utiliza datos ficticios. No constituye una validación en producción ni una prueba del servicio externo de IA.
