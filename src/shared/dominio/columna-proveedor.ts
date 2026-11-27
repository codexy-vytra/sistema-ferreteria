/**
 * Lee la primera columna de la planilla, que tiene los proveedores.
 *
 * No es una columna de proveedores a secas. Son tres cosas mezcladas en la
 * misma celda, separadas por barras:
 *
 *  - **proveedores**, que es lo que dice el encabezado: `CERDA`, `FERRALSUR`;
 *  - **varios proveedores** cuando el artículo se le compra a más de uno, y
 *    ahí **el principal es el primero**: en `DISTRIPLUS / LUCAS / TEBET` se le
 *    compra a Distriplus;
 *  - **el rubro**, cuando quien cargó la fila anotó de qué es en vez de a
 *    quién se le compra: `SANITARIOS`, `ELECTRICIDAD`, `BULONERIA`. Muchas
 *    veces van juntos: `SANITARIOS / cerda`.
 *
 * Distinguir las dos últimas importa porque de ahí sale a quién pertenece
 * cada código: un número de seis cifras en un artículo de sanitarios es un
 * código de Valle, y el mismo número en uno de electricidad es de Nico.
 */

import { extraerMarcas, sacarMarcas } from './marca'

/**
 * Las palabras de la columna que nombran mercadería y no a un proveedor.
 *
 * Es una lista a mano y no una regla, porque no hay regla: "CERDA" y "VALLE"
 * son apellidos de proveedores y a la vez palabras del diccionario, mientras
 * que "BULONERIA" no está en ningún diccionario y es un rubro. Lo único que
 * sabe la diferencia es quien conoce el negocio.
 *
 * Lo que no está acá se toma como proveedor, que es lo que son la enorme
 * mayoría de los nombres de esa columna.
 */
const NICHOS = new Set([
  'ALAMBRES',
  'ALCOHOL',
  'ARGOLLAS',
  'AUTOS',
  'BALINES',
  'BARRAS',
  'BASTAGOS',
  'BAZAR',
  'BOMBA',
  'BULONERIA',
  'CABLES',
  'CABOS',
  'CADENA',
  'CADENAS',
  'CANASTO',
  'CANDADOS',
  'CANOA',
  'CARRETEL',
  'CEMENTOS',
  'CERRAMIENTOS',
  'CINTA',
  'CINTAS',
  'CLAVOS',
  'COFRES',
  'COMPRESOR',
  'CORTACESPED',
  'DESTORNILLADORES',
  'DISCOS',
  'ELECTRICIDAD',
  'ENLOZADOS',
  'ESCALERAS',
  'ESCOFINAS',
  'FAROLES',
  'FALLEBA',
  'FICHAS',
  'FRATACHOS',
  'GARRAFAS',
  'GRAMPAS',
  'GRAMPITAS',
  'GRILLETES',
  'GUANTES',
  'HISOPO',
  'LAMPARAS',
  'LIJA',
  'LIMAS',
  'LIMPIEZA',
  'LINTERNAS',
  'LUPA',
  'MACETAS',
  'MACHOS',
  'MANGUERAS',
  'MANIJAS',
  'MANIJONES',
  'MARTILLO',
  'MARTILLOS',
  'MASCARAS',
  'MIRILLAS',
  'MORSAS',
  'MORZAS',
  'MOSQUITERO',
  'MOSQUITEROS',
  'NIVELES',
  'PAPELERA',
  'PARRILLA',
  'PILAS',
  'PISCINAS',
  'POMES',
  'POMOS',
  'PRENSAS',
  'QUIMICAS',
  'RAFIA',
  'RAMALES',
  'REFRIGERACION',
  'RUEDAS',
  'SANITARIOS',
  'SILLETA',
  'SOLVENTES',
  'SOPLETES',
  'SOPORTE',
  'TACOS',
  'TARUGOS',
  'TENSORES',
  'TORNIQUETE',
  'VENENOS',
  'ZARANDA',
])

/** Formas abreviadas que la planilla usa para el mismo rubro. */
const ABREVIATURAS: Record<string, string> = {
  ELECT: 'ELECTRICIDAD',
  'ELECT.': 'ELECTRICIDAD',
  ELECTRICID: 'ELECTRICIDAD',
  LIMP: 'LIMPIEZA',
  'LIMP.': 'LIMPIEZA',
  DESTORN: 'DESTORNILLADORES',
  'CABOS.': 'CABOS',
  'FRATACHOS.': 'FRATACHOS',
  BULO: 'BULONERIA',
}

/**
 * Quién trae cada marca.
 *
 * La planilla a veces anota la marca donde va el proveedor: hay 134 filas que
 * dicen "EMTOP". Pero a Emtop no se le compra: la trae Distriplus. Anotar a Emtop
 * como proveedor haría que la lista de pedidos tenga un proveedor al que
 * nadie le puede comprar.
 *
 * Lo que no está acá se toma como que la marca se le compra a quien la
 * fabrica, que para las marcas chicas suele ser así.
 */
const DISTRIBUIDOR_DE_LA_MARCA: Record<string, string> = {
  Emtop: 'DISTRIPLUS',
  // La misma casa trae las dos marcas; la amoladora Vanden es de Distriplus.
  Vanden: 'DISTRIPLUS',
  // Dictado por el dueño: las herramientas eléctricas de marca las trae
  // Toolmar, y los bocallaves Ruhlmann, Ferralsur.
  Bosch: 'TOOLMAR',
  'Black & Decker': 'TOOLMAR',
  Einhell: 'TOOLMAR',
  Skil: 'TOOLMAR',
  Ruhlmann: 'FERRALSUR',
}

/**
 * A quién se le compra una marca, si no es a ella misma.
 *
 * No distingue mayúsculas: el nombre de la marca llega escrito como lo
 * escribe el catálogo ("Emtop") o como lo escribe la planilla ("EMTOP").
 */
export function distribuidorDe(marca: string): string | null {
  const buscado = marca.trim().toUpperCase()
  for (const [m, distribuidor] of Object.entries(DISTRIBUIDOR_DE_LA_MARCA)) {
    if (m.toUpperCase() === buscado) return distribuidor
  }
  return null
}

/**
 * Los proveedores que nombra una celda de la hoja FALTANTES.
 *
 * FALTANTES es la lista de pedidos escrita a mano: cada bloque de renglones
 * lleva en su tercera columna a quién se le pide. Es la lista de proveedores
 * más confiable que hay, porque son los que de verdad le venden a la
 * ferretería hoy, y nombra algunos que la lista de precios escribe como si
 * fueran un rubro --"BAZAR", "PAPELERA", "PILAS" son casas, no estantes--.
 *
 * La celda viene con cosas pegadas que no son el nombre: la fecha del
 * pedido ("LUZMAR 25-09-26"), lo que hay que pagarle ("A PAGAR: 12.345,67
 * B"), saldos sueltos ("211.495 N"). Eso se saca; lo que queda son letras.
 *
 * Devuelve los nombres en el orden en que aparecen, como la columna de la
 * lista de precios: el primero es el principal.
 */
export function proveedoresEnFaltantes(celda: string): string[] {
  return (
    celda
      // Lo que viene después de "A PAGAR" son cuentas, no nombres.
      .replace(/a\s*pagar.*/i, '')
      .split('/')
      .map((trozo) =>
        trozo
          // La fecha del pedido, que anotan al lado del nombre.
          .replace(/\d{1,2}\s*-\s*\d{1,2}\s*-\s*\d{2,4}/g, ' ')
          // Cualquier otro número: son saldos y precios.
          .replace(/[\d.,]+/g, ' ')
          .replace(/[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ\s]/g, ' ')
          .replace(/\s+/g, ' ')
          .trim(),
      )
      // Con menos de cuatro letras no alcanza para reconocer a nadie, y de
      // esos largos salen las confusiones: "DOL" aparece adentro de medio
      // catálogo.
      .filter((nombre) => nombre.replace(/\s/g, '').length >= 4)
      .map(normalizar)
  )
}

export interface ColumnaProveedor {
  /** El rubro, cuando la celda lo nombra. */
  nicho: string | null
  /**
   * Las marcas que nombra la celda.
   *
   * La columna también las trae, y a veces abreviadas: "SANTA J. / ferrobase"
   * es una espátula Santa Juana que se le compra a Ferrobase. Buscando las
   * marcas solo en el nombre del producto, esas no aparecían nunca.
   */
  marcas: string[]
  /** Los proveedores, EN ORDEN. El primero es el principal. */
  proveedores: string[]
}

/**
 * Saca de la celda las anotaciones que no son ni rubro ni proveedor.
 *
 * El `c/iva` es el que obliga a hacer esto antes de separar por barras: trae
 * una barra adentro, así que "VALLE c/iva" partido por barra da "VALLE C" y
 * "IVA", y aparecía como un proveedor llamado "VALLE C" 360 veces.
 */
function limpiar(celda: string): string {
  return celda
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\b[cs]\s*\/\s*(1\/2\s*)?iva\b/gi, ' ')
    .replace(/\biva\s+inc\.?\b/gi, ' ')
    .replace(/\bno\s+tiene\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Quita de un trozo el rubro que trae adelante: "CABOS LUCAS" -> "LUCAS". */
function sacarNichoDeAdelante(trozo: string): { nicho: string | null; resto: string } {
  const palabras = trozo.split(' ')
  const primera = normalizar(palabras[0] ?? '')
  if (palabras.length > 1 && NICHOS.has(primera)) {
    return { nicho: primera, resto: palabras.slice(1).join(' ').trim() }
  }
  return { nicho: null, resto: trozo }
}

function normalizar(texto: string): string {
  return texto
    .trim()
    .toUpperCase()
    .replace(/[.,;:]+$/, '')
    .replace(/\s+/g, ' ')
}

/**
 * Los pedazos de la celda, limpios y en el orden en que vienen.
 *
 * Es el primer paso de `leerColumnaProveedor`, expuesto para quien necesita
 * decidir con otro criterio qué es cada pedazo: la auditoría de proveedores
 * compara contra la lista de la casa ANTES de decidir que algo es un rubro,
 * porque "BAZAR" y "PAPELERA" figuran acá como rubros y son casas a las que
 * se les compra.
 */
export function trozosDeLaCelda(celda: string): string[] {
  return limpiar(celda)
    .split(/[/,+&]/)
    .map((t) => normalizar(t))
    .filter((t) => t.length >= 2)
}

/**
 * El rubro que nombra el pedazo, o `null` si no es un rubro.
 *
 * Se prueba también sin espacios, porque la planilla parte las palabras en
 * cualquier lado: "TA RUGOS" y "CA BLES" son los rubros TARUGOS y CABLES, y
 * sin esto salían como nombres desconocidos que había que preguntar.
 */
export function rubroDelTrozo(trozo: string): string | null {
  const entero = normalizar(trozo)
  const comoNicho = ABREVIATURAS[entero] ?? entero
  if (NICHOS.has(comoNicho)) return comoNicho
  const junto = comoNicho.replace(/\s+/g, '')
  if (NICHOS.has(junto)) return junto
  return sacarNichoDeAdelante(trozo).nicho
}

/**
 * Separa la celda en su rubro y sus proveedores.
 *
 * El orden de los proveedores se conserva tal cual venía, porque es el dato:
 * el primero es a quien se le compra.
 */
export function leerColumnaProveedor(celda: string): ColumnaProveedor {
  const trozos = limpiar(celda)
    .split(/[/,+&]/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2)

  let nicho: string | null = null
  const marcas: string[] = []
  const proveedores: string[] = []
  /** Los trozos que son SOLO una marca, por si no hay ningún proveedor. */
  const marcasSolas: string[] = []

  for (const trozo of trozos) {
    const entero = normalizar(trozo)
    const comoNicho = ABREVIATURAS[entero] ?? entero

    if (NICHOS.has(comoNicho)) {
      nicho ??= comoNicho
      continue
    }

    // "CABOS LUCAS" y "CEMENTOS CEMAX" son el rubro y el proveedor pegados
    // sin barra en el medio.
    const partido = sacarNichoDeAdelante(trozo)
    if (partido.nicho) nicho ??= partido.nicho

    const resto = normalizar(partido.resto)
    if (resto.length < 2) continue

    // "FERRANOVA TRAMONTINA" es el proveedor y la marca en el mismo trozo.
    const encontradas = extraerMarcas(resto)
    for (const m of encontradas) if (!marcas.includes(m)) marcas.push(m)

    const sinMarca = normalizar(sacarMarcas(resto, encontradas))
    if (sinMarca.length >= 2) {
      if (!proveedores.includes(sinMarca)) proveedores.push(sinMarca)
    } else if (encontradas.length > 0) {
      // El trozo era solo la marca. Entonces el proveedor es quien la trae
      // —a Emtop la trae Distriplus— y, si no se sabe quién, la marca misma.
      // Pero recién si no aparece ningún proveedor de verdad en la celda.
      for (const m of encontradas) {
        const quienLaTrae = DISTRIBUIDOR_DE_LA_MARCA[m] ?? normalizar(m)
        if (!marcasSolas.includes(quienLaTrae)) marcasSolas.push(quienLaTrae)
      }
    }
  }

  if (proveedores.length === 0) proveedores.push(...marcasSolas)

  return { nicho, marcas, proveedores }
}

/** A quién se le compra el artículo. `null` si la celda solo nombra el rubro. */
export function proveedorPrincipal(celda: string): string | null {
  return leerColumnaProveedor(celda).proveedores[0] ?? null
}
