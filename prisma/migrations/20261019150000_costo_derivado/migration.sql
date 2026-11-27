-- El costo de algunos articulos no se carga: sale de la medida cerrada.
--
-- En la planilla son las celdas en rojo, con una formula del tipo =E1302/20:
-- el tornillo por 10 cuesta la caja de 200 dividida por 20, el taco por
-- unidad la bolsa de 500 dividida por 500, el metro de cable el rollo de
-- 100 dividido por 100. Al actualizar precios se toca la medida cerrada y el
-- resto se acomoda solo. Sin esto, subia el rollo y el metro se quedaba con
-- el costo viejo.
--
-- La medida cerrada puede ser otro articulo (el rollo) o una de las otras
-- cantidades del mismo articulo (la caja del tornillo, que vive en
-- "PrecioPorCantidad").
ALTER TABLE "Producto"
  ADD COLUMN "costoDesdeId" TEXT,
  ADD COLUMN "costoDesdePrecioId" TEXT,
  ADD COLUMN "costoDivisor" DECIMAL(14,4);

ALTER TABLE "Producto"
  ADD CONSTRAINT "Producto_costoDesdeId_fkey"
  FOREIGN KEY ("costoDesdeId") REFERENCES "Producto"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Producto"
  ADD CONSTRAINT "Producto_costoDesdePrecioId_fkey"
  FOREIGN KEY ("costoDesdePrecioId") REFERENCES "PrecioPorCantidad"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "Producto_costoDesdeId_idx" ON "Producto"("costoDesdeId");
CREATE INDEX "Producto_costoDesdePrecioId_idx" ON "Producto"("costoDesdePrecioId");

-- Una sola medida cerrada, nunca el articulo mismo, y un divisor que divida.
-- El divisor puede quedar sin medida cerrada si esta se borra (la clave
-- foranea la pone en NULL): entonces el costo vuelve a cargarse a mano.
ALTER TABLE "Producto"
  ADD CONSTRAINT chk_costo_desde_uno_solo
    CHECK ("costoDesdeId" IS NULL OR "costoDesdePrecioId" IS NULL),
  ADD CONSTRAINT chk_costo_desde_no_si_mismo
    CHECK ("costoDesdeId" IS NULL OR "costoDesdeId" <> "id"),
  ADD CONSTRAINT chk_costo_divisor_positivo
    CHECK ("costoDivisor" IS NULL OR "costoDivisor" > 0),
  ADD CONSTRAINT chk_costo_desde_con_divisor
    CHECK (("costoDesdeId" IS NULL AND "costoDesdePrecioId" IS NULL) OR "costoDivisor" IS NOT NULL);
