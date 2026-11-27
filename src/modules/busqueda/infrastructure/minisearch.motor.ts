import MiniSearch from 'minisearch'
import type { ArticuloBuscable } from '../domain/articulo'
import { normalizarTexto } from '@/shared/dominio/texto-busqueda'
import { clasificarCoincidencia, ordenarResultados } from '../domain/ranking'
import type { MotorBusqueda, OpcionesBusqueda, ResultadoBusqueda } from '../domain/motor.puerto'

/**
 * Motor de búsqueda en memoria, sobre MiniSearch.
 *
 * Corre en el navegador con el catálogo entero cargado. Con ~7.500 artículos,
 * armar el índice lleva unas décimas de segundo una sola vez, y después cada
 * búsqueda tarda menos de lo que la persona tarda en soltar la tecla.
 *
 * Dos decisiones que no son obvias:
 *
 *  - **Los códigos van en un Map aparte.** Un código es una búsqueda exacta,
 *    no difusa: si alguien tipea "2513" quiere ESE producto, no algo parecido.
 *    Resolverlo en un Map es instantáneo y evita que el motor de texto meta
 *    ruido. También es el camino del lector de códigos de barras.
 *
 *  - **El `fuzzy` solo se aplica a palabras largas.** Con tolerancia a errores
 *    en palabras de tres letras, "pvc" empieza a traer "pvb" y "pbc", y la
 *    lista se llena de cosas que no son. En palabras largas, en cambio, es lo
 *    que salva un "bulonneria" mal tipeado.
 *
 *  - **La categoría también se busca.** Escribiendo "discos diamantados"
 *    salen los veintisiete de esa categoría, incluso los que en el nombre no
 *    dicen las dos palabras. Es como se pide en el mostrador: por el rubro,
 *    no por el nombre exacto del renglón.
 */
export class MotorMiniSearch implements MotorBusqueda {
  private indice: MiniSearch<Indexable> | null = null
  private porCodigo = new Map<string, ArticuloBuscable>()
  private porId = new Map<string, ArticuloBuscable>()

  get cantidadIndexada(): number {
    return this.porId.size
  }

  indexar(productos: readonly ArticuloBuscable[]): void {
    const nuevo = prepararIndice(productos)
    nuevo.indice.addAll(nuevo.documentos)
    this.adoptar(nuevo)
  }

  async indexarSinTrabar(productos: readonly ArticuloBuscable[]): Promise<void> {
    const nuevo = prepararIndice(productos)
    await nuevo.indice.addAllAsync(nuevo.documentos, { chunkSize: TANDA })
    this.adoptar(nuevo)
  }

  /** Pasa a usar el índice nuevo, de una: nunca queda uno a medio armar. */
  private adoptar(nuevo: IndicePreparado): void {
    this.indice = nuevo.indice
    this.porId = nuevo.porId
    this.porCodigo = nuevo.porCodigo
  }

  actualizar(producto: ArticuloBuscable): void {
    this.porId.set(producto.codigoInterno, producto)
    this.porCodigo.set(producto.codigoInterno.toLowerCase(), producto)
    // `replace` saca el documento viejo del índice invertido y mete el
    // nuevo. Sin esto, buscar por el nombre anterior lo seguiría trayendo.
    this.indice?.replace(aIndexable(producto))
  }

  buscar(consulta: string, opciones: OpcionesBusqueda = {}): ResultadoBusqueda[] {
    const limite = opciones.limite ?? 30
    const normalizada = normalizarTexto(consulta)
    if (normalizada === '' || !this.indice) return []

    const resultados = new Map<string, ResultadoBusqueda>()

    // 1. Código exacto. Se resuelve antes que nada y pesa más que cualquier
    //    coincidencia de texto.
    const exacto = this.porCodigo.get(normalizada)
    if (exacto) {
      resultados.set(exacto.codigoInterno, {
        producto: exacto,
        motivo: 'codigo_exacto',
        score: Number.MAX_SAFE_INTEGER,
      })
    }

    // 2. Texto. `AND` para que cada palabra tipeada tenga que aparecer: quien
    //    escribe "caño 1/2 pvc" está acotando, no sumando alternativas.
    for (const r of this.indice.search(normalizada, {
      prefix: true,
      fuzzy: (termino) => (termino.length > 4 ? 0.2 : 0),
      combineWith: 'AND',
      // La categoría pesa como el nombre y no más: quien escribe "disco
      // diamantado" quiere los dos, el que se llama así y el que está en esa
      // categoría, y casi siempre son el mismo.
      boost: { codigo: 5, texto: 1, categoria: 1 },
    })) {
      const producto = this.porId.get(r.id as string)
      if (!producto) continue
      if (resultados.has(producto.codigoInterno)) continue
      resultados.set(producto.codigoInterno, {
        producto,
        motivo: clasificarCoincidencia(producto, normalizada),
        score: r.score,
      })
    }

    const visibles = opciones.incluirInactivos
      ? [...resultados.values()]
      : [...resultados.values()].filter((r) => r.producto.activo)

    return ordenarResultados(visibles, limite)
  }
}

/**
 * El artículo visto por el índice.
 *
 * La categoría se arma acá y no sale de `textoBusqueda` a propósito: ese
 * texto está guardado en la base desde la importación, y las categorías se
 * siguen moviendo y renombrando. Armándola al indexar, la búsqueda usa
 * siempre la que el artículo tiene HOY.
 */
function aIndexable(p: ArticuloBuscable): Indexable {
  return {
    id: p.codigoInterno,
    codigo: p.codigoInterno,
    texto: p.textoBusqueda,
    categoria: [p.subcategoria, p.subdivision].filter(Boolean).join(' ').toLowerCase(),
  }
}

interface Indexable {
  id: string
  codigo: string
  texto: string
  /** La categoría y la subcategoría, para poder pedir por rubro. */
  categoria: string
}

/**
 * Parte el texto en palabras sin romper las medidas.
 *
 * En ferretería las medidas son el dato: `1/2` tiene que quedar entero, porque
 * partido en "1" y "2" deja de distinguir un caño de media pulgada de
 * cualquier otra cosa con un 1 y un 2 en el nombre.
 */
function tokenizar(texto: string): string[] {
  return texto
    .split(/[^a-z0-9/."]+/i)
    .filter((t) => t.length > 0)
}

/**
 * Cuántos artículos se indexan por tanda en `indexarSinTrabar`.
 *
 * Con quinientos, cada tanda tarda una docena de milisegundos: menos que un
 * cuadro de la pantalla, así que el scroll no se entera.
 */
const TANDA = 500

interface IndicePreparado {
  indice: MiniSearch<Indexable>
  documentos: Indexable[]
  porId: Map<string, ArticuloBuscable>
  porCodigo: Map<string, ArticuloBuscable>
}

/** Arma un índice vacío y los documentos para llenarlo, sin tocar el que está en uso. */
function prepararIndice(productos: readonly ArticuloBuscable[]): IndicePreparado {
  const porId = new Map<string, ArticuloBuscable>()
  const porCodigo = new Map<string, ArticuloBuscable>()

  const documentos: Indexable[] = productos.map((p) => {
    porId.set(p.codigoInterno, p)
    porCodigo.set(p.codigoInterno.toLowerCase(), p)
    return aIndexable(p)
  })

  const indice = new MiniSearch<Indexable>({
    fields: ['codigo', 'texto', 'categoria'],
    storeFields: ['id'],
    // La MISMA normalización que se usó al armar `textoBusqueda`. Si
    // indexado y consulta normalizaran distinto, la búsqueda fallaría de
    // formas imposibles de reproducir.
    processTerm: (termino) => {
      const n = normalizarTexto(termino)
      return n === '' ? null : n
    },
    tokenize: tokenizar,
  })

  return { indice, documentos, porId, porCodigo }
}
