-- Las devoluciones se cargan como un renglon en negativo dentro de una venta:
-- el cliente trae algo y se le devuelve la plata, o se lo cambia por otra
-- cosa en la misma venta. Hay dos motivos y cambian lo que pasa con el stock:
--
--   FALLADO       vino roto o no funciona. No vuelve al estante: queda
--                 anotado en "Cambios y devoluciones" para reclamarlo.
--   NO_LE_SIRVIO  funciona, pero no era lo que buscaba. Vuelve al stock.
CREATE TYPE "MotivoDevolucion" AS ENUM ('FALLADO', 'NO_LE_SIRVIO');

-- El movimiento de stock del que vuelve al estante.
ALTER TYPE "TipoMovimientoStock" ADD VALUE 'DEVOLUCION';

ALTER TABLE "ItemVenta"
  ADD COLUMN "motivoDevolucion" "MotivoDevolucion",
  ADD COLUMN "detalleDevolucion" TEXT;

-- Un renglon en negativo sin motivo no se sabe si vuelve al stock, y uno con
-- motivo en positivo no es una devolucion. La regla va en la base para que
-- ninguna escritura la pueda saltear. Un renglon en cero no es nada.
ALTER TABLE "ItemVenta"
  ADD CONSTRAINT chk_item_venta_cantidad_no_cero CHECK ("cantidad" <> 0),
  ADD CONSTRAINT chk_item_venta_devolucion CHECK (("cantidad" < 0) = ("motivoDevolucion" IS NOT NULL));

-- La seccion de devoluciones lista solo estos renglones.
CREATE INDEX "ItemVenta_motivoDevolucion_idx" ON "ItemVenta"("motivoDevolucion");
