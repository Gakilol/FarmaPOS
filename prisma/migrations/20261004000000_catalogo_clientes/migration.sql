-- AlterTable
ALTER TABLE "Producto" ADD COLUMN     "imagenWeb" TEXT,
ADD COLUMN     "publicadoWeb" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "ventaLibreWeb" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "CuentaCatalogo" (
    "id" TEXT NOT NULL,
    "correo" TEXT NOT NULL,
    "cedulaNormalizada" TEXT NOT NULL,
    "nombreIngresado" TEXT NOT NULL,
    "idCliente" INTEGER,
    "correoVerificadoEn" TIMESTAMP(3) NOT NULL,
    "consentimientoEn" TIMESTAMP(3) NOT NULL,
    "activa" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CuentaCatalogo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CodigoAccesoCatalogo" (
    "id" TEXT NOT NULL,
    "correo" TEXT NOT NULL,
    "cedulaNormalizada" TEXT NOT NULL,
    "nombreIngresado" TEXT NOT NULL,
    "ipHash" TEXT,
    "codigoHash" TEXT NOT NULL,
    "venceEn" TIMESTAMP(3) NOT NULL,
    "intentos" INTEGER NOT NULL DEFAULT 0,
    "consumidoEn" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CodigoAccesoCatalogo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SesionCatalogo" (
    "id" TEXT NOT NULL,
    "cuentaId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "venceEn" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SesionCatalogo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PedidoCatalogo" (
    "id" TEXT NOT NULL,
    "solicitudId" TEXT NOT NULL,
    "cuentaId" TEXT NOT NULL,
    "estado" TEXT NOT NULL DEFAULT 'SOLICITADO',
    "total" DECIMAL(10,2) NOT NULL,
    "reservadoHasta" TIMESTAMP(3),
    "ventaId" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PedidoCatalogo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PedidoLineaCatalogo" (
    "id" TEXT NOT NULL,
    "pedidoId" TEXT NOT NULL,
    "idProducto" INTEGER NOT NULL,
    "tipoUnidad" TEXT NOT NULL,
    "cantidad" INTEGER NOT NULL,
    "unidades" INTEGER NOT NULL,
    "precioUnitario" DECIMAL(10,2) NOT NULL,
    "subtotal" DECIMAL(10,2) NOT NULL,

    CONSTRAINT "PedidoLineaCatalogo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReclamoVentaCatalogo" (
    "id" TEXT NOT NULL,
    "cuentaId" TEXT NOT NULL,
    "numeroRecibo" INTEGER NOT NULL,
    "fechaCompra" TIMESTAMP(3),
    "estado" TEXT NOT NULL DEFAULT 'PENDIENTE',
    "notaRevision" TEXT,
    "revisadoPor" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ReclamoVentaCatalogo_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CuentaCatalogo_correo_key" ON "CuentaCatalogo"("correo");

-- CreateIndex
CREATE UNIQUE INDEX "CuentaCatalogo_idCliente_key" ON "CuentaCatalogo"("idCliente");

-- CreateIndex
CREATE INDEX "CuentaCatalogo_cedulaNormalizada_idx" ON "CuentaCatalogo"("cedulaNormalizada");

-- CreateIndex
CREATE INDEX "CodigoAccesoCatalogo_correo_createdAt_idx" ON "CodigoAccesoCatalogo"("correo", "createdAt");

-- CreateIndex
CREATE INDEX "CodigoAccesoCatalogo_ipHash_createdAt_idx" ON "CodigoAccesoCatalogo"("ipHash", "createdAt");

-- CreateIndex
CREATE INDEX "CodigoAccesoCatalogo_venceEn_idx" ON "CodigoAccesoCatalogo"("venceEn");

-- CreateIndex
CREATE UNIQUE INDEX "SesionCatalogo_tokenHash_key" ON "SesionCatalogo"("tokenHash");

-- CreateIndex
CREATE INDEX "SesionCatalogo_cuentaId_venceEn_idx" ON "SesionCatalogo"("cuentaId", "venceEn");

-- CreateIndex
CREATE UNIQUE INDEX "PedidoCatalogo_solicitudId_key" ON "PedidoCatalogo"("solicitudId");

-- CreateIndex
CREATE UNIQUE INDEX "PedidoCatalogo_ventaId_key" ON "PedidoCatalogo"("ventaId");

-- CreateIndex
CREATE INDEX "PedidoCatalogo_estado_createdAt_idx" ON "PedidoCatalogo"("estado", "createdAt");

-- CreateIndex
CREATE INDEX "PedidoCatalogo_cuentaId_createdAt_idx" ON "PedidoCatalogo"("cuentaId", "createdAt");

-- CreateIndex
CREATE INDEX "ReclamoVentaCatalogo_estado_createdAt_idx" ON "ReclamoVentaCatalogo"("estado", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "ReclamoVentaCatalogo_cuentaId_numeroRecibo_key" ON "ReclamoVentaCatalogo"("cuentaId", "numeroRecibo");

-- AddForeignKey
ALTER TABLE "CuentaCatalogo" ADD CONSTRAINT "CuentaCatalogo_idCliente_fkey" FOREIGN KEY ("idCliente") REFERENCES "Cliente"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SesionCatalogo" ADD CONSTRAINT "SesionCatalogo_cuentaId_fkey" FOREIGN KEY ("cuentaId") REFERENCES "CuentaCatalogo"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PedidoCatalogo" ADD CONSTRAINT "PedidoCatalogo_cuentaId_fkey" FOREIGN KEY ("cuentaId") REFERENCES "CuentaCatalogo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PedidoCatalogo" ADD CONSTRAINT "PedidoCatalogo_ventaId_fkey" FOREIGN KEY ("ventaId") REFERENCES "Venta"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PedidoLineaCatalogo" ADD CONSTRAINT "PedidoLineaCatalogo_pedidoId_fkey" FOREIGN KEY ("pedidoId") REFERENCES "PedidoCatalogo"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PedidoLineaCatalogo" ADD CONSTRAINT "PedidoLineaCatalogo_idProducto_fkey" FOREIGN KEY ("idProducto") REFERENCES "Producto"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReclamoVentaCatalogo" ADD CONSTRAINT "ReclamoVentaCatalogo_cuentaId_fkey" FOREIGN KEY ("cuentaId") REFERENCES "CuentaCatalogo"("id") ON DELETE CASCADE ON UPDATE CASCADE;
