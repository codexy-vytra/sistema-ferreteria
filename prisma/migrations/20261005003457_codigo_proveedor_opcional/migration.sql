-- DropIndex
DROP INDEX "idx_producto_codigo_pattern";

-- AlterTable
ALTER TABLE "ProductoProveedor" ALTER COLUMN "codigoProveedor" DROP NOT NULL;

-- CreateIndex
CREATE INDEX "idx_producto_codigo_pattern" ON "Producto"("codigoInterno" text_pattern_ops);
