-- La fórmula con la que cada proveedor llega de su precio de factura al
-- costo de la ferretería: un descuento sobre su lista y el IVA sobre lo que
-- queda. Hasta ahora esa cuenta se hacía a mano antes de tipear el costo, y
-- por eso la planilla se contradice: el mismo margen del 70% aparece como
-- "70" en unas filas y como "105,7" en otras, que es 1,70 x 1,21.
--
-- Las dos columnas quedan NULL: null significa "este proveedor factura su
-- precio tal cual", que es el comportamiento de hoy. Nada cambia de precio
-- hasta que alguien cargue la fórmula proveedor por proveedor.
ALTER TABLE "Proveedor" ADD COLUMN "descuentoPct" DECIMAL(6,3);
ALTER TABLE "Proveedor" ADD COLUMN "ivaPct" DECIMAL(6,3);

-- El costo tal como lo factura el proveedor, que es el número que se tipea.
-- "costo" pasa a ser el resultado de aplicarle la fórmula, y es el que sigue
-- multiplicando el margen: así ningún reporte, ninguna venta congelada y
-- ningún precio se mueven por esta migración.
ALTER TABLE "Producto" ADD COLUMN "costoFactura" DECIMAL(14,4);
