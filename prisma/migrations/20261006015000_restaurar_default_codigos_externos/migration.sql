-- Devuelve el DEFAULT de Producto.codigosExternos.
--
-- La migración de faltantes arrastró un `DROP DEFAULT` que Prisma agregó solo:
-- el schema no declaraba `@default([])`, así que al diferenciar contra la base
-- vio un default de más y lo borró. Con la columna NOT NULL y sin default,
-- crear un producto sin pasarle el campo pasó a fallar.
--
-- Una migración aplicada no se edita: se corrige con otra.
ALTER TABLE "Producto" ALTER COLUMN "codigosExternos" SET DEFAULT ARRAY[]::TEXT[];
