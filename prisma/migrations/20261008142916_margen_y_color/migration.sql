-- Dos datos que hasta ahora no se guardaban y que el dueno necesita poder
-- tocar producto por producto.
--
-- margenPct: cuanto se le carga al costo, en por ciento. Es el numero que la
-- planilla tiene al lado del precio --60, 100, 150-- y no es el mismo para
-- todos. De el sale el precio:
--
--     precioEfectivo = costo * (1 + margenPct/100)
--     precioLista    = precioEfectivo * 1,12
--
-- Se guarda en vez de deducirlo del costo y el precio porque deducirlo
-- arrastra el redondeo: un margen de 300 vuelve como 299,9938.
--
-- color: con cual se distingue el articulo en la lista. Hasta ahora salia del
-- nombre, y eso alcanza para la cinta que se llama "AZUL" pero no para las
-- decenas que se distinguen por color sin decirlo. NULL deja que lo deduzca
-- el nombre, que sigue acertando en la mayoria.
ALTER TABLE "Producto"
  ADD COLUMN "margenPct" DECIMAL(9,4),
  ADD COLUMN "color"     TEXT;
