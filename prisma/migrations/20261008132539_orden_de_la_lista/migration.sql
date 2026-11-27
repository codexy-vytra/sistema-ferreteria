-- Donde va cada articulo en la lista.
--
-- Hasta ahora el orden salia del codigo, asi que una categoria no era una
-- cosa que se pudiera mover: era apenas una etiqueta sobre un tramo de
-- codigos consecutivos. Para correrla de lugar habia que renumerar el
-- catalogo, y el codigo es la identidad --lo usa la busqueda, el carrito y
-- cada venta vieja-- asi que renumerar no es una opcion.
--
-- Separando las dos cosas, el codigo se queda quieto para siempre y el orden
-- pasa a ser un dato que se puede cambiar.
ALTER TABLE "Producto" ADD COLUMN "orden" INTEGER NOT NULL DEFAULT 0;

-- Arranca siendo el orden de la planilla, que es el del codigo leido como
-- numero. De a mil para dejar lugar entre vecino y vecino: asi mover un
-- bloque es escribir solo ese bloque y no la lista entera.
--
-- El codigo se compara como NUMERO y no como texto: ordenado como texto, el
-- 10 va antes que el 9 y la lista sale barajada.
WITH numerada AS (
  SELECT
    "id",
    ROW_NUMBER() OVER (
      ORDER BY
        CASE WHEN "codigoInterno" ~ '^[0-9]+$' THEN 0 ELSE 1 END,
        CASE WHEN "codigoInterno" ~ '^[0-9]+$' THEN "codigoInterno"::bigint ELSE NULL END,
        "codigoInterno"
    ) AS fila
  FROM "Producto"
)
UPDATE "Producto" p
   SET "orden" = n.fila * 1000
  FROM numerada n
 WHERE p."id" = n."id";

-- La lista se lee entera ordenada por esto, en cada carga del catalogo.
CREATE INDEX "idx_producto_orden" ON "Producto"("orden");
