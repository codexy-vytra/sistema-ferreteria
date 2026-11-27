-- Los proveedores que facturan en dolares, y a que cotizacion.
--
-- Sin esto, el costo de esos articulos entra como si fueran pesos y el
-- margen calculado no tiene sentido.
--
-- La cotizacion va en el PROVEEDOR porque es suya y la actualiza de a una,
-- pero la moneda va en el PRODUCTO: un mismo proveedor puede facturar unos
-- articulos en dolares y otros en pesos.
ALTER TABLE "Proveedor" ADD COLUMN "cotizacion" DECIMAL(14,4);
ALTER TABLE "Proveedor" ADD COLUMN "cotizacionEn" TIMESTAMP(3);
ALTER TABLE "Proveedor" ADD CONSTRAINT chk_cotizacion_positiva
  CHECK ("cotizacion" IS NULL OR "cotizacion" > 0);

-- ARS | USD. Por defecto pesos.
ALTER TABLE "Producto" ADD COLUMN "moneda" TEXT NOT NULL DEFAULT 'ARS';
