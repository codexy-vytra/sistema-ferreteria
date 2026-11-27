-- Mas decimales en los porcentajes de la regla de precios.
--
-- El descuento que reproduce la planilla de la ferreteria es 1 - 1/1,12 =
-- 0,107142857..., y con Decimal(9,4) se guardaba truncado a 0,1071. Eso
-- desviaba $4,43 en un articulo de $92.000: poco por unidad, pero es un error
-- sistematico sobre todo el catalogo y encima hacia que los precios calculados
-- no coincidieran con los que la ferreteria viene cobrando.
--
-- Decimal(12,8) deja 8 decimales, con lo que el error baja a menos de un
-- millonesimo de peso, y sigue admitiendo markups grandes (hasta 9999,99999999).
ALTER TABLE "ReglaPrecio"
  ALTER COLUMN "markupPct"            TYPE DECIMAL(12, 8),
  ALTER COLUMN "ivaPct"               TYPE DECIMAL(12, 8),
  ALTER COLUMN "descuentoEfectivoPct" TYPE DECIMAL(12, 8);
