-- El color pasa a ser el de la FILA, y se guarda como "#rrggbb".
--
-- Antes era el color del producto: un nombre de una paleta de veintiuno,
-- deducido de su nombre ("DISCO AMARILLO") o elegido a mano, que se dibujaba
-- como un puntito al lado del nombre. El puntito era lindo y no se veia: la
-- lista la usan personas mayores y dos milimetros de color no alcanzan.
--
-- Ahora se pinta la fila entera con el color que la planilla le puso, que son
-- 108 tonos distintos y no veintiuno. Por eso el valor pasa a ser el codigo
-- hexadecimal: un nombre de paleta no puede representar lo que dice el Excel.
--
-- Los que ya estaban elegidos a mano se traducen a su hexadecimal para no
-- perderlos. "ninguno" --que significaba "no lleva color aunque el nombre
-- nombre uno"-- deja de hacer falta: sin deduccion por nombre, vacio ya es
-- eso mismo.
UPDATE "Producto" SET "color" = CASE "color"
  WHEN 'blanco'       THEN '#f5f5f5'
  WHEN 'negro'        THEN '#2b2b2b'
  WHEN 'rojo'         THEN '#d92d20'
  WHEN 'azul'         THEN '#2563eb'
  WHEN 'celeste'      THEN '#38bdf8'
  WHEN 'verde'        THEN '#16a34a'
  WHEN 'amarillo'     THEN '#eab308'
  WHEN 'naranja'      THEN '#ea580c'
  WHEN 'gris'         THEN '#9ca3af'
  WHEN 'marrón'       THEN '#92400e'
  WHEN 'violeta'      THEN '#7c3aed'
  WHEN 'rosa'         THEN '#ec4899'
  WHEN 'bordó'        THEN '#7f1d1d'
  WHEN 'beige'        THEN '#d6c7a8'
  WHEN 'turquesa'     THEN '#14b8a6'
  WHEN 'bronce'       THEN '#b08d57'
  WHEN 'dorado'       THEN '#d4af37'
  WHEN 'cromado'      THEN '#c0c4c8'
  WHEN 'niquelado'    THEN '#aeb4b8'
  WHEN 'plateado'     THEN '#b8bcc0'
  ELSE NULL
END
WHERE "color" IS NOT NULL;
