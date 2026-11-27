-- El mismo articulo se vende a mas de una cantidad: las arandelas por 10,
-- por 100 y por kilo; los tornillos por 10 y por caja. La planilla lo
-- escribe como renglones separados y en la lista eso triplica el articulo.
--
-- Hasta ahora habia lugar para UN segundo precio, en cuatro columnas del
-- producto (precioBulto*), y solo por unidades. Las arandelas necesitan dos
-- y uno es por peso, asi que el segundo precio pasa a ser una tabla: cada
-- fila es el mismo articulo a otra cantidad.
--
-- Expand/contract: las columnas viejas se copian aca y quedan sin uso. Se
-- borran en una migracion posterior, cuando el codigo desplegado ya no las
-- lea.
CREATE TABLE "PrecioPorCantidad" (
    "id" TEXT NOT NULL,
    "productoId" TEXT NOT NULL,
    "cantidad" DECIMAL(14,3) NOT NULL,
    "unidad" TEXT NOT NULL DEFAULT 'UN',
    "presentacion" TEXT,
    "nota" TEXT,
    "costo" DECIMAL(14,4),
    "precioLista" DECIMAL(14,2) NOT NULL,
    "precioEfectivo" DECIMAL(14,2) NOT NULL,
    "orden" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "PrecioPorCantidad_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "PrecioPorCantidad_productoId_unidad_cantidad_key"
  ON "PrecioPorCantidad"("productoId", "unidad", "cantidad");

ALTER TABLE "PrecioPorCantidad"
  ADD CONSTRAINT "PrecioPorCantidad_productoId_fkey"
  FOREIGN KEY ("productoId") REFERENCES "Producto"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Una cantidad en cero o negativa no es una presentacion, es un error de
-- tipeo. Y la unidad es una de dos: se cuenta o se pesa.
ALTER TABLE "PrecioPorCantidad"
  ADD CONSTRAINT chk_precio_por_cantidad_positiva CHECK ("cantidad" > 0),
  ADD CONSTRAINT chk_precio_por_cantidad_unidad CHECK ("unidad" IN ('UN', 'KG'));

-- Un cambio aca es un cambio del producto: las otras PCs se enteran por el
-- rev del producto, y el rev lo asigna su trigger en cada UPDATE. Tocar la
-- fila sin cambiar nada alcanza para que lo dispare. Va en un trigger por la
-- misma razon que el rev: para que ninguna escritura pueda olvidarse.
CREATE OR REPLACE FUNCTION tocar_producto_del_precio() RETURNS trigger AS $$
BEGIN
  IF TG_OP IN ('UPDATE', 'DELETE') THEN
    UPDATE "Producto" SET "id" = "id" WHERE "id" = OLD."productoId";
  END IF;
  IF TG_OP IN ('INSERT', 'UPDATE') THEN
    UPDATE "Producto" SET "id" = "id" WHERE "id" = NEW."productoId";
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_precio_por_cantidad_rev
  AFTER INSERT OR UPDATE OR DELETE ON "PrecioPorCantidad"
  FOR EACH ROW EXECUTE FUNCTION tocar_producto_del_precio();

-- Las cajas de los tornillos, tal cual estaban. El costo de la caja no lo
-- trae la planilla: es el de a diez por las veces que entra, redondeado una
-- sola vez al final (la misma cuenta que hacia la pantalla).
INSERT INTO "PrecioPorCantidad"
  ("id", "productoId", "cantidad", "unidad", "presentacion", "costo", "precioLista", "precioEfectivo")
SELECT
  'caja_' || p."id",
  p."id",
  p."unidadesPorBulto",
  'UN',
  'caja',
  CASE
    WHEN p."unidadesPorPrecio" > 0
     AND p."costo" > 0
     AND p."unidadesPorBulto" <> p."unidadesPorPrecio"
    THEN ROUND(p."costo" * p."unidadesPorBulto" / p."unidadesPorPrecio", 4)
  END,
  COALESCE(p."precioBultoLista", p."precioBultoEfectivo"),
  COALESCE(p."precioBultoEfectivo", p."precioBultoLista")
FROM "Producto" p
WHERE p."unidadesPorBulto" > 0
  AND (p."precioBultoLista" IS NOT NULL OR p."precioBultoEfectivo" IS NOT NULL);
