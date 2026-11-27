-- El id de Faltante lo pone la base.
--
-- Los faltantes se insertan con un INSERT ... ON CONFLICT escrito a mano: es
-- la única forma de que anotar dos veces el mismo artículo sume la cantidad
-- en una sola sentencia, sin la ventana por la que se cuelan dos cajas
-- anotando a la vez. En una sentencia a mano no hay cliente de Prisma que
-- complete el id, así que lo completa Postgres.
ALTER TABLE "Faltante" ALTER COLUMN "id" SET DEFAULT gen_random_uuid()::text;
