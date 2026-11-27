-- El rev de los productos es la version del catalogo: el navegador pregunta
-- "cambio algo desde la version tal?" y, si no, no se baja todo de nuevo.
--
-- Para que eso no mienta, todo lo que viaja en el catalogo tiene que subir
-- el rev al cambiar. El producto ya lo hace (trg_producto_rev) y sus otros
-- precios tambien (trg_precio_por_cantidad_rev). Faltaba el proveedor: el
-- catalogo muestra el nombre del proveedor principal y su codigo, y esos
-- viven en otras tablas. Sin esto, asignarle proveedor a mil articulos no
-- los hacia ver como cambiados y la lista seguia mostrando el de antes.

-- El vinculo producto-proveedor: alta, baja, o un cambio de lo que se ve.
CREATE OR REPLACE FUNCTION tocar_producto_del_vinculo() RETURNS trigger AS $$
BEGIN
  IF TG_OP IN ('UPDATE', 'DELETE') THEN
    UPDATE "Producto" SET "id" = "id" WHERE "id" = OLD."productoId";
  END IF;
  IF TG_OP = 'INSERT' OR (TG_OP = 'UPDATE' AND NEW."productoId" <> OLD."productoId") THEN
    UPDATE "Producto" SET "id" = "id" WHERE "id" = NEW."productoId";
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

-- El costo del vinculo no viaja en el catalogo: cambiarlo no tiene por que
-- hacer bajar todo de nuevo en las tres PCs.
CREATE TRIGGER trg_producto_proveedor_rev
  AFTER INSERT OR DELETE OR UPDATE OF "productoId", "proveedorId", "codigoProveedor", "esPrincipal"
  ON "ProductoProveedor"
  FOR EACH ROW EXECUTE FUNCTION tocar_producto_del_vinculo();

-- Renombrar un proveedor cambia lo que se ve en todos sus articulos.
CREATE OR REPLACE FUNCTION tocar_productos_del_proveedor() RETURNS trigger AS $$
BEGIN
  UPDATE "Producto" p
     SET "id" = p."id"
    FROM "ProductoProveedor" pp
   WHERE pp."productoId" = p."id"
     AND pp."proveedorId" = NEW."id"
     AND pp."esPrincipal";
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_proveedor_nombre_rev
  AFTER UPDATE OF "nombre" ON "Proveedor"
  FOR EACH ROW
  WHEN (OLD."nombre" IS DISTINCT FROM NEW."nombre")
  EXECUTE FUNCTION tocar_productos_del_proveedor();
