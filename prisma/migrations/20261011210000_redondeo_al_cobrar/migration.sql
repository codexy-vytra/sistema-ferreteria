-- Lo que se le suma al total al cobrar, por redondeo.
--
-- En el mostrador el precio calculado casi nunca es el que entra a la caja:
-- "17.190" se cobra 18.000 porque no hay cambio, o se deja en 17.200 para no
-- juntar monedas. La plata que entra tiene que ser la que figura en el cierre
-- de caja, asi que `total` pasa a ser LO COBRADO y esta columna guarda la
-- diferencia contra la suma de los renglones.
--
-- En su propia columna y no mezclado en el total: sin esto, un total que no
-- coincide con la suma de sus items parece un error de calculo, y no hay
-- forma de saber cuanto se redondeo en el mes.
--
-- Solo suma: redondear para abajo seria regalar plata sin dejar registro.
ALTER TABLE "Venta" ADD COLUMN "redondeo" DECIMAL(14,2) NOT NULL DEFAULT 0;
ALTER TABLE "Venta" ADD CONSTRAINT chk_redondeo_no_negativo CHECK ("redondeo" >= 0);
