-- CreateEnum
CREATE TYPE "EstadoFaltante" AS ENUM ('PENDIENTE', 'PEDIDO', 'RECIBIDO', 'CANCELADO');

-- DropIndex
DROP INDEX "idx_producto_codigo_pattern";

-- AlterTable
ALTER TABLE "Producto" ALTER COLUMN "codigosExternos" DROP DEFAULT;

-- CreateTable
CREATE TABLE "Faltante" (
    "id" TEXT NOT NULL,
    "proveedorId" TEXT,
    "productoId" TEXT,
    "descripcion" TEXT NOT NULL,
    "codigoInterno" TEXT,
    "cantidad" DECIMAL(14,3) NOT NULL,
    "estado" "EstadoFaltante" NOT NULL DEFAULT 'PENDIENTE',
    "notas" TEXT,
    "anotadoPorId" TEXT,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizadoEn" TIMESTAMP(3) NOT NULL,
    "pedidoEn" TIMESTAMP(3),
    "recibidoEn" TIMESTAMP(3),

    CONSTRAINT "Faltante_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Faltante_proveedorId_estado_creadoEn_idx" ON "Faltante"("proveedorId", "estado", "creadoEn");

-- CreateIndex
CREATE INDEX "Faltante_estado_creadoEn_idx" ON "Faltante"("estado", "creadoEn");

-- CreateIndex
CREATE INDEX "Faltante_productoId_idx" ON "Faltante"("productoId");

-- CreateIndex
CREATE INDEX "idx_producto_codigo_pattern" ON "Producto"("codigoInterno" text_pattern_ops);

-- AddForeignKey
ALTER TABLE "Faltante" ADD CONSTRAINT "Faltante_proveedorId_fkey" FOREIGN KEY ("proveedorId") REFERENCES "Proveedor"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Faltante" ADD CONSTRAINT "Faltante_productoId_fkey" FOREIGN KEY ("productoId") REFERENCES "Producto"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Faltante" ADD CONSTRAINT "Faltante_anotadoPorId_fkey" FOREIGN KEY ("anotadoPorId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Un solo renglón PENDIENTE por producto y proveedor.
--
-- Es lo que permite que anotar dos veces el mismo artículo SUME la cantidad en
-- vez de dejar dos renglones, y que lo haga en una sola sentencia con
-- ON CONFLICT: sin el índice, dos cajas anotando a la vez dejarían dos filas.
--
-- Es PARCIAL a propósito: una vez pedido o recibido, el renglón queda como
-- historia y el artículo se puede volver a anotar.
--
-- Va en SQL a mano porque Prisma no sabe declarar índices parciales.
CREATE UNIQUE INDEX "idx_faltante_pendiente_unico"
    ON "Faltante" ("proveedorId", "productoId")
 WHERE "estado" = 'PENDIENTE' AND "productoId" IS NOT NULL AND "proveedorId" IS NOT NULL;
