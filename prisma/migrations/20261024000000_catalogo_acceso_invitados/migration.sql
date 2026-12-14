ALTER TABLE "CuentaCatalogo" ADD COLUMN "passwordHash" TEXT;
ALTER TABLE "CuentaCatalogo" ALTER COLUMN "correoVerificadoEn" DROP NOT NULL;
ALTER TABLE "PedidoCatalogo" ALTER COLUMN "cuentaId" DROP NOT NULL;
ALTER TABLE "PedidoCatalogo" ADD COLUMN "nombreRetiro" TEXT;
ALTER TABLE "PedidoCatalogo" ADD COLUMN "invitadoHash" TEXT;

CREATE TABLE "IntentoAccesoCatalogo" (
    "id" TEXT NOT NULL,
    "clave" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "IntentoAccesoCatalogo_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "IntentoAccesoCatalogo_clave_createdAt_idx" ON "IntentoAccesoCatalogo"("clave", "createdAt");
