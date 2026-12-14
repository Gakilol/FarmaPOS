-- CreateTable
CREATE TABLE "OfertaCatalogo" (
    "id" SERIAL NOT NULL,
    "productoId" INTEGER NOT NULL,
    "presentacion" TEXT NOT NULL,
    "precio" DECIMAL(10,2) NOT NULL,
    "inicio" TIMESTAMP(3) NOT NULL,
    "fin" TIMESTAMP(3) NOT NULL,
    "activa" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "OfertaCatalogo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ColeccionCatalogo" (
    "id" SERIAL NOT NULL,
    "titulo" TEXT NOT NULL,
    "productoIds" INTEGER[],
    "orden" INTEGER NOT NULL DEFAULT 0,
    "visible" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "ColeccionCatalogo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RetiroCatalogo" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "direccion" TEXT NOT NULL,
    "horario" TEXT NOT NULL,
    "mapa" TEXT,

    CONSTRAINT "RetiroCatalogo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ResenaCatalogo" (
    "id" SERIAL NOT NULL,
    "cuentaId" TEXT NOT NULL,
    "productoId" INTEGER NOT NULL,
    "estrellas" INTEGER NOT NULL,
    "comentario" TEXT NOT NULL,
    "estado" TEXT NOT NULL DEFAULT 'PENDIENTE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ResenaCatalogo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AvisoReposicionCatalogo" (
    "id" SERIAL NOT NULL,
    "cuentaId" TEXT NOT NULL,
    "productoId" INTEGER NOT NULL,
    "presentacion" TEXT NOT NULL,
    "enviadoEn" TIMESTAMP(3),
    "intentoEn" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AvisoReposicionCatalogo_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "OfertaCatalogo_productoId_activa_inicio_fin_idx" ON "OfertaCatalogo"("productoId", "activa", "inicio", "fin");

-- CreateIndex
CREATE INDEX "ResenaCatalogo_productoId_estado_createdAt_idx" ON "ResenaCatalogo"("productoId", "estado", "createdAt");

-- CreateIndex
CREATE INDEX "ResenaCatalogo_estado_createdAt_idx" ON "ResenaCatalogo"("estado", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "ResenaCatalogo_cuentaId_productoId_key" ON "ResenaCatalogo"("cuentaId", "productoId");

-- CreateIndex
CREATE INDEX "AvisoReposicionCatalogo_enviadoEn_intentoEn_idx" ON "AvisoReposicionCatalogo"("enviadoEn", "intentoEn");

-- CreateIndex
CREATE UNIQUE INDEX "AvisoReposicionCatalogo_cuentaId_productoId_presentacion_key" ON "AvisoReposicionCatalogo"("cuentaId", "productoId", "presentacion");

-- AddForeignKey
ALTER TABLE "OfertaCatalogo" ADD CONSTRAINT "OfertaCatalogo_productoId_fkey" FOREIGN KEY ("productoId") REFERENCES "Producto"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResenaCatalogo" ADD CONSTRAINT "ResenaCatalogo_cuentaId_fkey" FOREIGN KEY ("cuentaId") REFERENCES "CuentaCatalogo"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResenaCatalogo" ADD CONSTRAINT "ResenaCatalogo_productoId_fkey" FOREIGN KEY ("productoId") REFERENCES "Producto"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AvisoReposicionCatalogo" ADD CONSTRAINT "AvisoReposicionCatalogo_cuentaId_fkey" FOREIGN KEY ("cuentaId") REFERENCES "CuentaCatalogo"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AvisoReposicionCatalogo" ADD CONSTRAINT "AvisoReposicionCatalogo_productoId_fkey" FOREIGN KEY ("productoId") REFERENCES "Producto"("id") ON DELETE CASCADE ON UPDATE CASCADE;
