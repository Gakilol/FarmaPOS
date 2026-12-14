-- La utilidad monetaria se calcula desde ventas y costos; el campo de margen
-- del catálogo ya no forma parte del contrato del producto.
ALTER TABLE "Producto" DROP COLUMN "margenUtilidad";
