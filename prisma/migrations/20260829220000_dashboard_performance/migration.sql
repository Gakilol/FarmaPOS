-- Support role-aware dashboard aggregates and high-volume operational lists.
CREATE INDEX IF NOT EXISTS "Cliente_activo_tipoPerfil_idx"
  ON "Cliente"("activo", "tipoPerfil");

CREATE INDEX IF NOT EXISTS "Producto_activo_esServicio_stockActual_idx"
  ON "Producto"("activo", "esServicio", "stockActual");

CREATE INDEX IF NOT EXISTS "Lote_activo_fechaVencimiento_stockActual_idx"
  ON "Lote"("activo", "fechaVencimiento", "stockActual");

CREATE INDEX IF NOT EXISTS "MovimientoInventario_tipo_createdAt_idx"
  ON "MovimientoInventario"("tipo", "createdAt");

CREATE INDEX IF NOT EXISTS "Venta_estado_fecha_idx"
  ON "Venta"("estado", "fecha");

CREATE INDEX IF NOT EXISTS "DetalleVenta_idVenta_idx"
  ON "DetalleVenta"("idVenta");

CREATE INDEX IF NOT EXISTS "DetalleVenta_idProducto_idx"
  ON "DetalleVenta"("idProducto");

CREATE INDEX IF NOT EXISTS "Cita_estado_fecha_idx"
  ON "Cita"("estado", "fecha");

CREATE INDEX IF NOT EXISTS "Cita_idCliente_fecha_idx"
  ON "Cita"("idCliente", "fecha");

CREATE INDEX IF NOT EXISTS "AtencionPodologica_fecha_idx"
  ON "AtencionPodologica"("fecha");

CREATE INDEX IF NOT EXISTS "CajaSesion_estado_cerradaEn_idx"
  ON "CajaSesion"("estado", "cerradaEn");

CREATE INDEX IF NOT EXISTS "AccesoPaciente_creadoPor_createdAt_idx"
  ON "AccesoPaciente"("creadoPor", "createdAt");
