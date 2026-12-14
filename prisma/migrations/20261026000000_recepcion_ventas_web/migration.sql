INSERT INTO "Rol" ("nombre") VALUES ('RECEPCIONISTA') ON CONFLICT ("nombre") DO NOTHING;

ALTER TABLE "Venta"
  ADD COLUMN "canalVenta" TEXT NOT NULL DEFAULT 'FISICA',
  ADD COLUMN "tarjetaUltimos4" VARCHAR(4),
  ADD COLUMN "titularTarjeta" VARCHAR(120);

UPDATE "Venta" SET "canalVenta" = 'WEB'
WHERE "id" IN (SELECT "ventaId" FROM "PedidoCatalogo" WHERE "ventaId" IS NOT NULL);

ALTER TABLE "PedidoCatalogo"
  ADD COLUMN "metodoPago" TEXT,
  ADD COLUMN "tarjetaUltimos4" VARCHAR(4),
  ADD COLUMN "titularTarjeta" VARCHAR(120),
  ADD COLUMN "listoEn" TIMESTAMP(3);

UPDATE "PedidoCatalogo" SET "listoEn" = "updatedAt" WHERE "estado" = 'LISTO';
CREATE INDEX "Venta_canalVenta_metodoPago_fecha_idx" ON "Venta"("canalVenta", "metodoPago", "fecha");
ALTER TABLE "Venta" ADD CONSTRAINT "Venta_canalVenta_check" CHECK ("canalVenta" IN ('FISICA', 'WEB'));
ALTER TABLE "Venta" ADD CONSTRAINT "Venta_tarjeta_check" CHECK (
  ("tarjetaUltimos4" IS NULL AND "titularTarjeta" IS NULL) OR
  ("metodoPago" IS NOT NULL AND "metodoPago" = 'TARJETA' AND "tarjetaUltimos4" IS NOT NULL AND "tarjetaUltimos4" ~ '^[0-9]{4}$' AND "titularTarjeta" IS NOT NULL AND length(trim("titularTarjeta")) >= 2)
);
ALTER TABLE "PedidoCatalogo" ADD CONSTRAINT "PedidoCatalogo_metodoPago_check" CHECK ("metodoPago" IS NULL OR "metodoPago" IN ('EFECTIVO', 'TARJETA', 'TRANSFERENCIA'));
ALTER TABLE "PedidoCatalogo" ADD CONSTRAINT "PedidoCatalogo_tarjeta_check" CHECK (
  ("tarjetaUltimos4" IS NULL AND "titularTarjeta" IS NULL) OR
  ("metodoPago" IS NOT NULL AND "metodoPago" = 'TARJETA' AND "tarjetaUltimos4" IS NOT NULL AND "tarjetaUltimos4" ~ '^[0-9]{4}$' AND "titularTarjeta" IS NOT NULL AND length(trim("titularTarjeta")) >= 2)
);
