-- Donde la planilla deja un renglon en blanco.
--
-- Es como la lista de papel separa los discos de una medida de los de la
-- otra: sin titulo, solo aire. Hasta ahora ese dato se usaba para nombrar el
-- grupo y despues se tiraba, asi que las divisiones que no se podian nombrar
-- --la mayoria-- se perdian y la lista quedaba de corrido.
--
-- Arranca en false para todos: lo llena `pnpm grupos` leyendo la planilla.
ALTER TABLE "Producto" ADD COLUMN "abreGrupo" BOOLEAN NOT NULL DEFAULT false;
