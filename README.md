# FarmaPOS

FarmaPOS reúne ventas, caja, inventario por lotes y atención podológica en una aplicación web. También incluye un catálogo independiente para solicitar pedidos y pagarlos al retirar.

- **Operación de farmacia.** Ventas, devoluciones, compras, proveedores, inventario FEFO y reportes Excel y PDF.
- **Atención podológica.** Agenda, recetas, tratamientos, exámenes y enlaces temporales para pacientes.
- **Acceso por rol.** Administración, farmacia, recepción y personal clínico.
- **Catálogo.** Productos publicados, ofertas y pedidos para retiro.

La aplicación usa Next.js, React, TypeScript, Prisma y PostgreSQL. Las integraciones de almacenamiento, correo e IA requieren configuración propia.

## Demostración

![Inventario de FarmaPOS con seis productos ficticios](docs/capturas/inventario-demo.png)

[Ver el catálogo con datos ficticios](docs/capturas/catalogo-demo.png).

## Probar en local

Requiere Node.js 24, npm y una base PostgreSQL vacía y desechable. Usa un entorno dedicado con datos ficticios. Los comandos siguientes modifican esa base.

1. Instala las dependencias y copia la plantilla de configuración.

   ```sh
   npm ci
   cp .env.example .env
   ```

   En PowerShell, usa `Copy-Item .env.example .env`. Completa ambas URL de PostgreSQL con tu base de desarrollo. En una instancia local puedes usar la misma URL para ambas. Genera un `JWT_SECRET` aleatorio de al menos 32 bytes y configura `SEED_ADMIN_EMAIL` y `SEED_ADMIN_PASSWORD` con una cuenta ficticia y una contraseña de al menos 14 caracteres.

2. Crea el esquema local, carga catálogos y roles e inicia la aplicación.

   ```sh
   npx prisma db push --skip-generate
   npm run prisma:seed
   npm run dev
   ```

   Abre [FarmaPOS en localhost](http://localhost:3000). `db push` es el procedimiento de desarrollo para una base vacía. La cadena histórica de migraciones requiere trabajo adicional para inicializar una base nueva mediante `prisma migrate deploy`. El seed solo crea usuarios cuando se configuran explícitamente.

3. Para usar la tienda, establece `NEXT_PUBLIC_CATALOGO_URL=http://localhost:3001` y genera un `CATALOGO_API_SECRET` de al menos 32 caracteres en la configuración principal. Configura el mismo secreto en el catálogo.

   ```sh
   cd catalogo
   npm ci
   cp .env.example .env.local
   npm run dev
   ```

   El catálogo usa `CATALOGO_SOURCE_URL` para conectarse a tu instancia. Publica productos ficticios de venta libre desde **Catálogo y pedidos** para verlos en la tienda local.

## Comprobaciones

```sh
npm run lint
npm run typecheck
npm test
npm run test:security
npm run test:dashboard
npm run build
```

Ejecuta también `npm run lint`, `npm run typecheck` y `npm run build` dentro de `catalogo/`. Los cambios de código pasan por revisión y CI. Las pruebas que escriben en la base requieren una instancia desechable.

## Contribuciones y licencia

- [Contribuir](CONTRIBUTING.md)
- [Arquitectura](docs/ARCHITECTURE.md)
- [Reporte privado de vulnerabilidades](SECURITY.md)
- [Licencia MIT](LICENSE) y [licencias de terceros](THIRD_PARTY_NOTICES.md)
