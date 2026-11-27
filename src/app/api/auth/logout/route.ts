import { cookies } from 'next/headers'
import { NOMBRE_COOKIE } from '@/modules/auth/infrastructure/jwt.jose'

export const runtime = 'nodejs'

export async function POST() {
  ;(await cookies()).delete(NOMBRE_COOKIE)
  return Response.json({ ok: true })
}
