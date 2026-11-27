-- Subcategoria del producto.
--
-- La planilla organiza la lista con filas de encabezado sin precio
-- ("CINTAS AISLANTES", "DISCOS DIAMANT."), y todo lo que viene abajo pertenece
-- a esa seccion hasta el encabezado siguiente. Es como esta ordenada la lista
-- en papel y como la recorre quien atiende el mostrador, asi que se guarda.
ALTER TABLE "Producto" ADD COLUMN "subcategoria" TEXT;

-- Para agrupar y filtrar por seccion sin recorrer el catalogo entero.
CREATE INDEX "idx_producto_subcategoria" ON "Producto" ("subcategoria");
