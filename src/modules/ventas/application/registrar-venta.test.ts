import { describe, expect, it, vi } from 'vitest'
import { registrarVenta } from './registrar-venta'
import { CobroInvalidoError, FallaPasajeraError, VentaDuplicadaError } from '../domain/errores'
import type { RepoVentas, VentaParaGrabar } from './registrar-venta'
import type { VentaSolicitud } from '../contratos'
import type { VentaRegistrada } from '../contratos'

const UN_ID = '11111111-2222-4333-8444-555555555555'

function solicitud(parcial: Partial<VentaSolicitud> = {}): VentaSolicitud {
  return {
    clientRequestId: UN_ID,
    medio: 'EFECTIVO',
    recibido: null,
    cobrado: null,
    fechaCliente: null,
    items: [
      {
        codigoInterno: 'A1',
        nombre: 'CAÑO EPOXI 1/2',
        medida: '1/2',
        cantidad: 2,
        precioEfectivo: '1000.00',
        precioLista: '1120.00',
      },
    ],
    ...parcial,
  }
}

const VENTA: VentaRegistrada = {
  id: 'v1',
  numero: 1,
  fecha: '2026-10-05T12:00:00.000Z',
  medio: 'EFECTIVO',
  total: '2000.00',
  redondeo: '0.00',
  vuelto: null,
  repetida: false,
  existencias: [],
}

/** Repo de mentira que guarda lo último que le mandaron. */
function repoQueGuarda() {
  const grabadas: VentaParaGrabar[] = []
  const repo: RepoVentas = {
    registrar: vi.fn(async (v) => {
      grabadas.push(v)
      return VENTA
    }),
    buscarPorClientRequestId: vi.fn(async () => null),
  }
  return { repo, grabadas }
}

describe('registrar una venta', () => {
  it('calcula el total en el servidor y no le cree al navegador', async () => {
    const { repo, grabadas } = repoQueGuarda()

    await registrarVenta(solicitud(), 'u1', { repo })

    expect(grabadas[0]?.total).toBe('2000.00')
    expect(grabadas[0]?.lineas[0]?.subtotal).toBe('2000.00')
  })

  it('cobra el precio de lista si el cliente paga con tarjeta', async () => {
    const { repo, grabadas } = repoQueGuarda()

    await registrarVenta(solicitud({ medio: 'TARJETA_CREDITO' }), 'u1', { repo })

    expect(grabadas[0]?.lineas[0]?.precioUnitario).toBe('1120.00')
    expect(grabadas[0]?.total).toBe('2240.00')
  })

  it('guarda el precio de lista como referencia aunque haya cobrado el de contado', async () => {
    const { repo, grabadas } = repoQueGuarda()

    await registrarVenta(solicitud(), 'u1', { repo })

    expect(grabadas[0]?.lineas[0]?.precioUnitario).toBe('1000.00')
    expect(grabadas[0]?.lineas[0]?.precioListaSnap).toBe('1120.00')
  })

  it('calcula el vuelto cuando se anota con cuánto pagó', async () => {
    const { repo, grabadas } = repoQueGuarda()

    await registrarVenta(solicitud({ recibido: '5000.00' }), 'u1', { repo })

    expect(grabadas[0]?.recibido).toBe('5000.00')
    expect(grabadas[0]?.vuelto).toBe('3000.00')
  })

  it('no guarda vuelto si no se paga en efectivo, aunque venga un importe recibido', async () => {
    const { repo, grabadas } = repoQueGuarda()

    await registrarVenta(solicitud({ medio: 'TRANSFERENCIA', recibido: '5000.00' }), 'u1', { repo })

    expect(grabadas[0]?.recibido).toBeNull()
    expect(grabadas[0]?.vuelto).toBeNull()
  })

  it('rechaza el cobro si lo recibido no alcanza', async () => {
    const { repo } = repoQueGuarda()

    await expect(registrarVenta(solicitud({ recibido: '10.00' }), 'u1', { repo })).rejects.toThrow(
      CobroInvalidoError,
    )
    expect(repo.registrar).not.toHaveBeenCalled()
  })

  it('rechaza la cuenta corriente mientras no haya clientes', async () => {
    const { repo } = repoQueGuarda()

    await expect(
      registrarVenta(solicitud({ medio: 'CUENTA_CORRIENTE' }), 'u1', { repo }),
    ).rejects.toThrow(CobroInvalidoError)
  })

  it('pasa el usuario y el identificador de idempotencia tal cual', async () => {
    const { repo, grabadas } = repoQueGuarda()

    await registrarVenta(solicitud(), 'u-vendedor', { repo })

    expect(grabadas[0]?.usuarioId).toBe('u-vendedor')
    expect(grabadas[0]?.clientRequestId).toBe(UN_ID)
  })
})

describe('un envío repetido no cobra dos veces', () => {
  it('devuelve la venta que ya existía, marcada como repetida', async () => {
    const repo: RepoVentas = {
      registrar: vi.fn(async () => {
        throw new VentaDuplicadaError(UN_ID)
      }),
      buscarPorClientRequestId: vi.fn(async () => ({ ...VENTA, repetida: true })),
    }

    const venta = await registrarVenta(solicitud(), 'u1', { repo })

    expect(venta.id).toBe('v1')
    expect(venta.repetida).toBe(true)
  })

  it('reintenta si la otra caja todavía no confirmó, y devuelve su venta', async () => {
    // Prisma detecta el duplicado con un ON CONFLICT, que no espera a que la
    // otra transacción confirme: se puede recibir "ya existe" y no encontrar
    // la venta todavía. Un instante después aparece.
    const buscar = vi
      .fn<RepoVentas['buscarPorClientRequestId']>()
      .mockResolvedValueOnce(null)
      .mockResolvedValue({ ...VENTA, repetida: true })

    const repo: RepoVentas = {
      registrar: vi.fn(async () => {
        throw new VentaDuplicadaError(UN_ID)
      }),
      buscarPorClientRequestId: buscar,
    }

    const venta = await registrarVenta(solicitud(), 'u1', { repo })

    expect(venta.id).toBe('v1')
    expect(venta.repetida).toBe(true)
    expect(buscar).toHaveBeenCalledTimes(2)
  })

  it('reintenta insertar si la otra transacción se cayó y no dejó venta', async () => {
    // El otro caso del mismo empate: la transacción que tenía la clave vuelve
    // atrás. Entonces no hay ninguna venta y la que corresponde grabar es ésta.
    const registrar = vi
      .fn<RepoVentas['registrar']>()
      .mockRejectedValueOnce(new VentaDuplicadaError(UN_ID))
      .mockResolvedValue(VENTA)

    const repo: RepoVentas = {
      registrar,
      buscarPorClientRequestId: vi.fn(async () => null),
    }

    const venta = await registrarVenta(solicitud(), 'u1', { repo })

    expect(venta.repetida).toBe(false)
    expect(registrar).toHaveBeenCalledTimes(2)
  })

  it('si la base dice que está duplicada pero no aparece nunca, el error sube', async () => {
    // No debería pasar nunca. Si pasa, hay algo roto de verdad y taparlo con
    // una venta inventada sería peor que fallar.
    const repo: RepoVentas = {
      registrar: vi.fn(async () => {
        throw new VentaDuplicadaError(UN_ID)
      }),
      buscarPorClientRequestId: vi.fn(async () => null),
    }

    await expect(registrarVenta(solicitud(), 'u1', { repo })).rejects.toThrow(VentaDuplicadaError)
  })
})

describe('cuando la base está dormida', () => {
  // Neon suspende la base a los cinco minutos sin consultas y despertarla
  // tarda uno a tres segundos. La primera venta después de un rato tranquilo
  // se encuentra con que no se puede ni abrir la transacción. No falló la
  // venta: falló el saludo a la base.

  it('vuelve a intentar y la venta entra igual', async () => {
    vi.useFakeTimers()
    try {
      let intentos = 0
      const repo: RepoVentas = {
        registrar: vi.fn(async () => {
          intentos++
          if (intentos <= 2) throw new FallaPasajeraError('P2028')
          return VENTA
        }),
        buscarPorClientRequestId: vi.fn(async () => null),
      }

      const promesa = registrarVenta(solicitud(), 'u1', { repo })
      await vi.runAllTimersAsync()

      await expect(promesa).resolves.toMatchObject({ id: 'v1', repetida: false })
      expect(intentos).toBe(3)
    } finally {
      vi.useRealTimers()
    }
  })

  it('el vendedor no se entera: no le llega el error', async () => {
    vi.useFakeTimers()
    try {
      const repo: RepoVentas = {
        registrar: vi
          .fn<RepoVentas['registrar']>()
          .mockRejectedValueOnce(new FallaPasajeraError('la base devolvió una venta vacía'))
          .mockResolvedValue(VENTA),
        buscarPorClientRequestId: vi.fn(async () => null),
      }

      const promesa = registrarVenta(solicitud(), 'u1', { repo })
      await vi.runAllTimersAsync()

      await expect(promesa).resolves.toMatchObject({ numero: 1 })
    } finally {
      vi.useRealTimers()
    }
  })

  it('si no vuelve nunca, falla y no se queda girando', async () => {
    vi.useFakeTimers()
    try {
      const repo: RepoVentas = {
        registrar: vi.fn(async () => {
          throw new FallaPasajeraError('P1001')
        }),
        buscarPorClientRequestId: vi.fn(async () => null),
      }

      const promesa = registrarVenta(solicitud(), 'u1', { repo })
      const esperado = expect(promesa).rejects.toThrow(FallaPasajeraError)
      await vi.runAllTimersAsync()
      await esperado

      // Cinco intentos: el primero y cuatro esperas. Más que eso no es
      // esperar a la base, es colgar la caja.
      expect(repo.registrar).toHaveBeenCalledTimes(5)
    } finally {
      vi.useRealTimers()
    }
  })

  it('reintentar no duplica: siempre va el mismo clientRequestId', async () => {
    vi.useFakeTimers()
    try {
      const vistos: string[] = []
      let intentos = 0
      const repo: RepoVentas = {
        registrar: vi.fn(async (v) => {
          vistos.push(v.clientRequestId)
          if (++intentos <= 2) throw new FallaPasajeraError('P2028')
          return VENTA
        }),
        buscarPorClientRequestId: vi.fn(async () => null),
      }

      const promesa = registrarVenta(solicitud(), 'u1', { repo })
      await vi.runAllTimersAsync()
      await promesa

      expect(vistos).toEqual([UN_ID, UN_ID, UN_ID])
    } finally {
      vi.useRealTimers()
    }
  })

  it('las dos causas de reintento no se gastan los intentos entre sí', async () => {
    // Una base lenta no tiene por qué consumir los reintentos que existen
    // para resolver la carrera con otra caja.
    vi.useFakeTimers()
    try {
      let intentos = 0
      const repo: RepoVentas = {
        registrar: vi.fn(async () => {
          intentos++
          if (intentos <= 4) throw new FallaPasajeraError('P2028')
          throw new VentaDuplicadaError(UN_ID)
        }),
        buscarPorClientRequestId: vi.fn(async () => VENTA),
      }

      const promesa = registrarVenta(solicitud(), 'u1', { repo })
      await vi.runAllTimersAsync()

      await expect(promesa).resolves.toMatchObject({ repetida: true })
      expect(intentos).toBe(5)
    } finally {
      vi.useRealTimers()
    }
  })
})
