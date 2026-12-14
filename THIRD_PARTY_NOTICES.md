# Avisos de terceros

El archivo [LICENSE](LICENSE) rige el código propio distribuido bajo MIT. Los componentes y paquetes de terceros conservan sus licencias y avisos de copyright.

| Componente | Licencia | Aviso o referencia |
| --- | --- | --- |
| Componentes derivados de shadcn/ui | MIT | [Aviso de shadcn](licenses/shadcn-ui-MIT.txt) |
| Next.js y React | MIT | Avisos incluidos por sus paquetes npm |
| Prisma y el cliente Prisma | Apache-2.0 | Avisos incluidos por sus paquetes npm |
| `png-js` 2.0.0 | MIT | Licencia incluida en el paquete; el campo está ausente en el lockfile |

Los lockfiles de [FarmaPOS](package-lock.json) y del [catálogo](catalogo/package-lock.json) identifican las versiones de las dependencias directas y transitivas. La distribución de código fuente excluye módulos instalados y binarios de terceros. Si se distribuye una compilación que incluya dependencias, conserva los avisos y verifica las obligaciones de ese artefacto, incluidas las aplicables a componentes como libvips en Sharp bajo LGPL y paquetes bajo MPL.

Las capturas de demostración se generan en una instancia local con registros ficticios.
