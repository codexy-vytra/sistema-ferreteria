-- DropIndex
DROP INDEX "idx_producto_codigo_pattern";

-- AlterTable
ALTER TABLE "Faltante" ALTER COLUMN "id" SET DEFAULT gen_random_uuid()::text;

-- AlterTable
ALTER TABLE "Producto" ADD COLUMN     "precioActualizadoEn" TIMESTAMP(3),
ADD COLUMN     "subdivision" TEXT;

-- CreateIndex
CREATE INDEX "idx_producto_codigo_pattern" ON "Producto"("codigoInterno" text_pattern_ops);

-- CreateIndex
CREATE INDEX "idx_producto_subdivision" ON "Producto"("subcategoria", "subdivision");

-- Relleno de precioActualizadoEn para lo que ya estaba cargado.
--
-- La fecha sale del historial de precios cuando lo hay; si el producto nunca
-- cambió de precio desde que se importó, vale la fecha en que se cargó. Lo
-- que no se puede es dejarla vacía: en la lista, una fila sin fecha se lee
-- como "nunca se tocó" y no como "no sabemos".
UPDATE "Producto" p
   SET "precioActualizadoEn" = COALESCE(
         (SELECT MAX(h."creadoEn")
            FROM "HistorialPrecio" h
           WHERE h."productoId" = p.id
             AND (h."precioListaNuevo" IS NOT NULL OR h."precioEfectivoNuevo" IS NOT NULL)),
         p."creadoEn")
 WHERE p."precioActualizadoEn" IS NULL;
