-- Marca y medida como columnas propias del producto.
--
-- Ninguna de las dos existe en la planilla de la ferreteria: la marca esta
-- mezclada en la columna de rubro/proveedor, y la medida viene adentro del
-- nombre ("CAÑO EPOXI 1/2", "BOLSAS ESCOMBRO X 10U. 45 X 0,65").
--
-- Se agregan nullable porque hoy no hay dato para todos los productos. La
-- medida se completa con el extractor y las dos quedan editables, para que una
-- correccion a mano no se pierda en la proxima importacion.
ALTER TABLE "Producto"
  ADD COLUMN "marca"  TEXT,
  ADD COLUMN "medida" TEXT;

-- Para poder filtrar y agrupar por marca sin recorrer el catalogo entero.
CREATE INDEX "idx_producto_marca" ON "Producto" ("marca");
