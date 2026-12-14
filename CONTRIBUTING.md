# Contribuir a FarmaPOS

Gracias por tu interés en mejorar FarmaPOS, un sistema de gestión de farmacia y clínica podológica.

## Primeros pasos

1. Lee el [README](README.md), la [arquitectura](docs/ARCHITECTURE.md) y la [política de seguridad](SECURITY.md).
2. Configura un entorno local siguiendo el README, con una base PostgreSQL de desarrollo independiente. Si pruebas adjuntos, usa almacenamiento privado de pruebas.
3. Crea una rama para tu cambio. Usa exclusivamente datos ficticios; nunca utilices credenciales, adjuntos clínicos ni bases de datos de producción.
4. Ejecuta los controles pertinentes:

```bash
npm run lint
npm run typecheck
npm test
npm run test:security
npm run test:dashboard
npm run build
```

Las pruebas que modifican datos requieren una instancia desechable, tal como indica el README.

## Proponer cambios

- Describe el problema, la solución y cómo verificaste el cambio.
- Mantén los cambios pequeños y enfocados; añade pruebas cuando corresponda.
- Abre un pull request hacia `main`. No incluyas información personal, claves, tokens, copias de seguridad ni capturas con datos reales.
- Para vulnerabilidades utiliza el canal privado descrito en [SECURITY.md](SECURITY.md), no un issue público.

Las contribuciones deben respetar los permisos de terceros y la licencia del proyecto.
