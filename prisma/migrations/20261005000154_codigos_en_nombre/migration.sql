-- Codigos que la planilla dejo pegados adentro del nombre.
--
-- "TEE 1 PPN 024197", "CUERITO DE 3/4 COMP. 412013": son codigos de proveedor
-- o de fabrica anotados al lado del nombre. Mezclados ahi ensucian la lista y
-- no sirven para nada; separados, el nombre se lee limpio y los codigos quedan
-- disponibles para pedir el articulo.
--
-- El nombre original no se modifica: esta columna solo dice que codigos tenia.
ALTER TABLE "Producto"
  ADD COLUMN "codigosExternos" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
