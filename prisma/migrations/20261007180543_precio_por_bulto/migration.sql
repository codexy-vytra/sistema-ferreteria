-- La tornilleria tiene dos precios y la planilla los escribe como dos
-- renglones distintos: el mismo tornillo una vez a precio por 10 unidades y
-- otra vez, cincuenta filas mas abajo, por bolsita de 100 o 200.
--
-- En el mostrador eso es un estorbo: buscar "tornillo 6 x 1" devuelve dos
-- resultados iguales con precios que se llevan veinte veces. Es el mismo
-- articulo a dos cantidades y va en una sola fila.
--
-- Las cuatro columnas son nullable: la enorme mayoria del catalogo se vende
-- por unidad y no las usa. Expand/contract: primero existen vacias, despues
-- el script las llena.
ALTER TABLE "Producto"
  ADD COLUMN "unidadesPorPrecio"   INTEGER,
  ADD COLUMN "precioBultoLista"    DECIMAL(14,2),
  ADD COLUMN "precioBultoEfectivo" DECIMAL(14,2),
  ADD COLUMN "unidadesPorBulto"    INTEGER;
