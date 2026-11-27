-- El redondeo del mostrador tambien va para abajo.
--
-- La primera version solo dejaba cobrar de mas: 17.190 se cobra 18.000
-- porque no hay cambio. Pero pasa igual de seguido al reves --92.036,10 se
-- cobra 92.000, porque esos seis pesos no los quiere nadie-- y el CHECK lo
-- rechazaba, asi que esa venta no se podia registrar como se cobro.
--
-- Lo que importa es que el total sea la plata que de verdad entro a la caja.
ALTER TABLE "Venta" DROP CONSTRAINT IF EXISTS chk_redondeo_no_negativo;
