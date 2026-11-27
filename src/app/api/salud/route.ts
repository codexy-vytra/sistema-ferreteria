export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * Chequeo de estado.
 *
 * Responde si la aplicación está viva y si puede hablar con la base, con el
 * tiempo que tardó la consulta. Sirve para tres cosas concretas:
 *
 *  - verificar un despliegue de punta a punta, incluida la base;
 *  - confirmar que la función y la base quedaron en la misma región (si
 *    `region` dice gru1 y la consulta tarda pocos milisegundos, están juntas;
 *    si tarda más de 100 ms, quedaron en continentes distintos);
 *  - despertar la base, que en el plan gratuito de Neon se suspende a los
 *    5 minutos de inactividad. La primera consulta después de eso tarda unos
 *    segundos, y conviene que la pague este endpoint y no un cliente esperando
 *    en el mostrador.
 *
 * Nunca lanza: si la base no responde, lo dice con un 503. Un chequeo de estado
 * que se cae no sirve para diagnosticar nada.
 */
export async function GET() {
  const inicio = Date.now()

  let base: { ok: boolean; ms?: number; error?: string }
  try {
    const { prisma } = await import('@/shared/db/prisma')
    const t0 = Date.now()
    await prisma.$queryRaw`SELECT 1`
    base = { ok: true, ms: Date.now() - t0 }
  } catch (error) {
    base = { ok: false, error: error instanceof Error ? error.message : String(error) }
  }

  return Response.json(
    {
      ok: base.ok,
      base,
      region: process.env['VERCEL_REGION'] ?? 'local',
      entorno: process.env['VERCEL_ENV'] ?? 'local',
      totalMs: Date.now() - inicio,
    },
    { status: base.ok ? 200 : 503 },
  )
}
