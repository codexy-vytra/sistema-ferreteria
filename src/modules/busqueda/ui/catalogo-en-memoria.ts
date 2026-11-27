import { snapshotSchema, type ProductoSnapshot, type Snapshot } from '@/modules/catalogo/contratos'
import { ordenarParaLista } from '@/shared/dominio/orden-medida'
import type { ArticuloBuscable } from '../domain/articulo'
import type { MotorBusqueda } from '../domain/motor.puerto'

/**
 * El catálogo, guardado mientras la pestaña esté abierta.
 *
 * Vive afuera de la pantalla a propósito. La lista se desmonta cada vez que
 * se va a Proveedores o a Ventas, y si el catálogo viviera adentro se iría
 * con ella: volver a la lista eran cinco segundos de bajar siete mil
 * artículos y rearmar el índice, para mostrar lo mismo que había.
 *
 * Tres cosas hacen que entrar sea rápido sin que la búsqueda se resienta:
 *
 *  1. **Lo que se ve, primero.** En frío se piden los primeros artículos de
 *     la lista --una consulta chica-- y se muestran en el acto. El catálogo
 *     entero llega atrás y reemplaza al principio cuando está listo.
 *  2. **El índice se arma de a tandas** (`indexarSinTrabar`), así la
 *     pantalla no se congela justo cuando alguien empezó a hacer scroll.
 *  3. **"¿Cambió algo?" antes de bajar todo.** Volviendo a la lista, o al
 *     volver a la pestaña, se pregunta por la versión. Si es la misma, el
 *     servidor contesta un 304 vacío y no se baja nada.
 *
 * Es por sesión: si entra otra persona, lo guardado se tira antes de mostrar
 * nada. Un vendedor no puede ver los costos que quedaron del dueño.
 */

export type EstadoCatalogo =
  | { tipo: 'cargando' }
  | {
      tipo: 'listo'
      /** Cuántos tiene el catálogo entero. */
      total: number
      /** Cuántos llegaron. Menos que el total mientras llega el resto. */
      cargados: number
      /** Si ya está todo. Antes, se ve y se busca solo en el principio. */
      completo: boolean
      generadoEn: string
      incluyeCostos: boolean
    }
  | { tipo: 'error'; mensaje: string }

/** Lo que la pantalla necesita, de una sola vez: se reemplaza entero en cada cambio. */
export interface FotoDelCatalogo {
  estado: EstadoCatalogo
  /** En el orden de la lista. */
  articulos: ArticuloBuscable[]
  /** El índice de esos mismos artículos. `null` mientras no llegó nada. */
  motor: MotorBusqueda | null
}

/** Lo que puede cambiar de un artículo sin que se mueva de lugar. */
export type CambiosDelArticulo = Partial<ArticuloBuscable> & { codigoInterno: string }

/**
 * Cuántos se piden primero.
 *
 * Alcanza para llenar varias pantallas de scroll y es una consulta chica: lo
 * que tarda es armar siete mil, no doscientos cincuenta.
 */
const PRIMEROS = 250

/**
 * Cada cuánto, como mucho, se pregunta si cambió algo.
 *
 * La pregunta es barata, pero ir y volver de Proveedores tres veces en un
 * minuto no tiene por qué hacerla tres veces.
 */
const REVISAR_CADA_MS = 30_000

/**
 * Cuánto se espera antes de volver a pedir el catálogo entero si falló.
 *
 * Las fallas del momento existen: la base de Neon se duerme a los cinco
 * minutos y tarda un par de segundos en despertar, y la primera consulta se
 * la come. Mientras se reintenta, lo que ya se ve se sigue viendo.
 */
const ESPERAS_SI_FALLA = [1_000, 3_000]

const VACIA: FotoDelCatalogo = { estado: { tipo: 'cargando' }, articulos: [], motor: null }

type Respuesta =
  | { tipo: 'datos'; snapshot: Snapshot; version: string | null }
  | { tipo: 'igual' }
  | { tipo: 'error'; mensaje: string; pasajero: boolean }

class CatalogoEnMemoria {
  private foto: FotoDelCatalogo = VACIA
  private readonly escuchas = new Set<() => void>()
  /** De quién es lo guardado. Otra sesión, otro catálogo. */
  private clave: string | null = null
  /** La versión del catálogo entero que se tiene (el ETag). */
  private version: string | null = null
  private crearMotor: (() => MotorBusqueda) | null = null
  private enCurso: Promise<void> | null = null
  private ultimaRevision = 0
  /**
   * Sube cada vez que se tira lo guardado.
   *
   * Una carga que empezó antes ve que cambió y no publica nada: si no, el
   * catálogo de la sesión anterior aparecería después de cerrarla.
   */
  private generacion = 0
  /** Lo que se editó mientras se armaba un catálogo nuevo: se le vuelve a aplicar. */
  private cambiosPendientes: CambiosDelArticulo[] = []
  private escuchandoLaPestana = false

  suscribir = (escucha: () => void): (() => void) => {
    this.escuchas.add(escucha)
    return () => this.escuchas.delete(escucha)
  }

  leer = (): FotoDelCatalogo => this.foto

  /** Lo que se usa en el servidor, donde no hay nada guardado. */
  leerVacia = (): FotoDelCatalogo => VACIA

  /**
   * Que haya catálogo: lo carga si no hay, o pregunta si cambió si ya hay.
   *
   * Se llama cada vez que la lista se monta. Es barato llamarlo de más.
   */
  asegurar(crearMotor: () => MotorBusqueda, clave: string): void {
    if (this.clave !== clave) {
      this.olvidar()
      this.clave = clave
    }
    this.crearMotor = crearMotor
    this.escucharLaPestana()

    if (this.enCurso) return
    const { estado } = this.foto
    if (estado.tipo === 'listo' && estado.completo) {
      this.revisarSiCambio()
      return
    }
    this.correr(() => this.cargarDeCero())
  }

  /** Tira lo guardado. Al cerrar la sesión, o si entra otra persona. */
  olvidar(): void {
    this.generacion++
    this.clave = null
    this.version = null
    this.enCurso = null
    this.cambiosPendientes = []
    this.ultimaRevision = 0
    this.publicar(VACIA)
  }

  /**
   * Deja un artículo al día en la lista y en el índice, sin recargar.
   *
   * Editar un precio no puede costar lo mismo que cargar el catálogo. El
   * orden de la lista no se toca: lo que cambia de un artículo editado son
   * sus datos, no su lugar.
   */
  reemplazar(cambios: CambiosDelArticulo): void {
    if (this.enCurso) this.cambiosPendientes.push(cambios)
    const { articulos, motor } = this.foto
    const i = articulos.findIndex((a) => a.codigoInterno === cambios.codigoInterno)
    if (i === -1) return

    const actualizado: ArticuloBuscable = { ...articulos[i]!, ...cambios }
    motor?.actualizar(actualizado)
    const copia = [...articulos]
    copia[i] = actualizado
    this.publicar({ ...this.foto, articulos: copia })
  }

  private publicar(foto: FotoDelCatalogo): void {
    this.foto = foto
    for (const escucha of this.escuchas) escucha()
  }

  private correr(tarea: () => Promise<void>): void {
    const generacion = this.generacion
    this.enCurso = tarea().finally(() => {
      if (generacion === this.generacion) {
        this.enCurso = null
        this.cambiosPendientes = []
      }
    })
  }

  private async cargarDeCero(): Promise<void> {
    const generacion = this.generacion

    // 1. Lo que se ve primero. Si falla no importa: el catálogo entero, que
    //    viene atrás, dice si hay un problema de verdad.
    const principio = await this.pedir(`/api/catalogo/snapshot?primeros=${PRIMEROS}`, null)
    if (generacion !== this.generacion) return
    if (principio.tipo === 'datos' && principio.snapshot.parcial) {
      const articulos = principio.snapshot.productos.map(aArticuloBuscable)
      const motor = this.motorNuevo()
      // Son pocos: indexarlos de una tarda menos que un cuadro de la pantalla.
      motor.indexar(articulos)
      this.publicar({
        estado: estadoListo(principio.snapshot, articulos.length, false),
        articulos: ordenarParaLista(articulos),
        motor,
      })
    }

    // 2. El catálogo entero, con un par de reintentos si la falla es del
    //    momento.
    let todo = await this.pedir('/api/catalogo/snapshot', null)
    for (const espera of ESPERAS_SI_FALLA) {
      if (todo.tipo !== 'error' || !todo.pasajero) break
      await new Promise((seguir) => setTimeout(seguir, espera))
      if (generacion !== this.generacion) return
      todo = await this.pedir('/api/catalogo/snapshot', null)
    }
    if (generacion !== this.generacion) return
    if (todo.tipo === 'datos') {
      await this.adoptar(todo.snapshot, todo.version, generacion)
      return
    }
    if (todo.tipo === 'error' && this.foto.articulos.length === 0) {
      this.publicar({ ...VACIA, estado: { tipo: 'error', mensaje: todo.mensaje } })
    }
    // Si falló pero ya se ve el principio de la lista, se deja: sirve más que
    // una pantalla de error. La próxima vez que se vuelva a la lista se
    // intenta de nuevo.
  }

  /**
   * Pregunta si el catálogo cambió y, si cambió, lo reemplaza por atrás.
   *
   * Mientras tanto se sigue viendo y buscando en el que había: el nuevo
   * entra entero, de una, cuando está listo.
   */
  private revisarSiCambio(): void {
    if (this.enCurso || this.version === null) return
    if (Date.now() - this.ultimaRevision < REVISAR_CADA_MS) return
    this.ultimaRevision = Date.now()

    this.correr(async () => {
      const generacion = this.generacion
      const respuesta = await this.pedir('/api/catalogo/snapshot', this.version)
      if (generacion !== this.generacion) return
      // Si falla la pregunta, se queda con lo que tiene: un catálogo de hace
      // un rato sirve mucho más que una pantalla de error.
      if (respuesta.tipo === 'datos') {
        await this.adoptar(respuesta.snapshot, respuesta.version, generacion)
      }
    })
  }

  private async adoptar(
    snapshot: Snapshot,
    version: string | null,
    generacion: number,
  ): Promise<void> {
    const articulos = snapshot.productos.map(aArticuloBuscable)
    const motor = this.motorNuevo()
    await motor.indexarSinTrabar(articulos)
    if (generacion !== this.generacion) return

    this.version = version
    this.ultimaRevision = Date.now()
    this.publicar({
      estado: estadoListo(snapshot, articulos.length, true),
      // Las secciones quedan en el orden de la lista en papel y, adentro de
      // cada una, los artículos se agrupan y se ordenan por medida.
      articulos: ordenarParaLista(articulos),
      motor,
    })

    // Lo que se editó mientras llegaba: el catálogo que se pidió puede ser
    // de antes de la edición, y la edición no se puede perder.
    const pendientes = this.cambiosPendientes
    this.cambiosPendientes = []
    for (const cambios of pendientes) this.reemplazar(cambios)
  }

  private motorNuevo(): MotorBusqueda {
    if (!this.crearMotor) throw new Error('El catálogo se usó antes de asegurarlo')
    return this.crearMotor()
  }

  private async pedir(url: string, version: string | null): Promise<Respuesta> {
    try {
      const respuesta = await fetch(url, {
        headers: version === null ? {} : { 'If-None-Match': version },
        // La versión la maneja esto, no la caché del navegador.
        cache: 'no-store',
      })
      if (respuesta.status === 304) return { tipo: 'igual' }
      if (respuesta.status === 401) {
        return { tipo: 'error', mensaje: 'Se cerró la sesión. Volvé a entrar.', pasajero: false }
      }
      if (!respuesta.ok) {
        return {
          tipo: 'error',
          mensaje: `El servidor respondió ${respuesta.status}`,
          // Un 5xx puede ser la base despertando; un 4xx no se arregla solo.
          pasajero: respuesta.status >= 500,
        }
      }
      const datos = snapshotSchema.safeParse(await respuesta.json())
      if (!datos.success) {
        return {
          tipo: 'error',
          mensaje: 'El catálogo llegó con un formato inesperado',
          pasajero: false,
        }
      }
      return { tipo: 'datos', snapshot: datos.data, version: respuesta.headers.get('ETag') }
    } catch {
      return {
        tipo: 'error',
        mensaje: 'No se pudo cargar el catálogo. Revisá la conexión.',
        pasajero: true,
      }
    }
  }

  /**
   * Al volver a la pestaña, se pregunta si cambió algo.
   *
   * Es lo que hace que un precio cambiado en otra PC aparezca acá sin
   * recargar: quien vuelve a la lista después de atender a alguien la
   * encuentra al día.
   */
  private escucharLaPestana(): void {
    if (this.escuchandoLaPestana || typeof document === 'undefined') return
    this.escuchandoLaPestana = true
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible') return
      const { estado } = this.foto
      if (estado.tipo === 'listo' && estado.completo) this.revisarSiCambio()
    })
  }
}

function estadoListo(snapshot: Snapshot, cargados: number, completo: boolean): EstadoCatalogo {
  return {
    tipo: 'listo',
    total: snapshot.total,
    cargados,
    completo,
    generadoEn: snapshot.generadoEn,
    incluyeCostos: snapshot.incluyeCostos,
  }
}

/** El único catálogo de la pestaña. */
export const catalogo = new CatalogoEnMemoria()

/** Tira el catálogo guardado. Va al cerrar la sesión. */
export function olvidarElCatalogo(): void {
  catalogo.olvidar()
}

/** Un artículo del catálogo cargado, por su código. `undefined` si no está. */
export function articuloDelCatalogo(codigoInterno: string): ArticuloBuscable | undefined {
  return catalogo.leer().articulos.find((a) => a.codigoInterno === codigoInterno)
}

/**
 * Traduce un producto del catálogo a lo que entiende el buscador.
 *
 * Este mapeo es el único punto donde los dos módulos se tocan, y está acá —en
 * la capa que conoce a los dos— para que ninguno de ellos tenga que conocer al
 * otro.
 */
function aArticuloBuscable(p: ProductoSnapshot): ArticuloBuscable {
  return {
    codigoInterno: p.c,
    nombre: p.n,
    marca: p.m,
    color: p.co,
    abreGrupo: p.ag,
    colorLetra: p.cl,
    medida: p.d,
    subcategoria: p.u,
    subdivision: p.v,
    precioActualizadoEn: p.f,
    codigosExternos: p.x,
    costo: p.k,
    costoSaleDe: p.cd === null ? null : { codigo: p.cd.c, cantidadId: p.cd.i, divisor: p.cd.d },
    textoBusqueda: p.t,
    precioLista: p.l,
    precioEfectivo: p.e,
    unidadesPorPrecio: p.un,
    otrosPrecios: p.ot.map((o) => ({
      id: o.i,
      cantidad: o.c,
      unidad: o.u,
      presentacion: o.p,
      nota: o.n,
      precioLista: o.l,
      precioEfectivo: o.e,
      costo: o.k,
    })),
    stock: p.s,
    stockMinimo: p.sm,
    controlaStock: p.cs,
    activo: p.a,
    grupo: p.g,
    codigoDelProveedor: p.q,
    popularidad: p.p,
  }
}
