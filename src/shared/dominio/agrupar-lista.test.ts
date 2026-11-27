import { describe, expect, it } from 'vitest'
import { agruparParaLista, type ArticuloAgrupable } from './agrupar-lista'

function art(
  codigoInterno: string,
  nombre: string,
  subcategoria: string | null = 'SECCION',
  subdivision: string | null = null,
  abreGrupo = false,
  medida: string | null = null,
): ArticuloAgrupable {
  return { codigoInterno, nombre, subcategoria, subdivision, abreGrupo, medida }
}

/** Un artículo con su medida, para los cortes por calibre. */
function conMedida(codigo: string, nombre: string, seccion: string, medida: string) {
  return art(codigo, nombre, seccion, null, false, medida)
}

/** El mismo artículo, con el renglón en blanco que la planilla deja arriba. */
function conHueco(a: ArticuloAgrupable): ArticuloAgrupable {
  return { ...a, abreGrupo: true }
}

/** Los renglones que no son artículos, para leer el resultado de un vistazo. */
const encabezados = (renglones: ReturnType<typeof agruparParaLista>) =>
  renglones
    .filter((r) => r.tipo !== 'articulo')
    .map((r) => (r.tipo === 'separador' ? 'separador' : `${r.tipo}:${r.nombre}`))

/** Una sección con suficientes artículos para que valga la pena subdividirla. */
function relleno(desde: number, cuantos: number, nombre: string, seccion = 'SECCION') {
  return Array.from({ length: cuantos }, (_, i) =>
    art(String(desde + i), `${nombre} ${i + 1}`, seccion),
  )
}

/** Un tramo de artículos con la subdivisión que marcó la planilla. */
function conSubdivision(
  desde: number,
  cuantos: number,
  nombre: string,
  seccion: string,
  subdivision: string,
) {
  return Array.from({ length: cuantos }, (_, i) =>
    art(String(desde + i), `${nombre} ${i + 1}`, seccion, subdivision),
  )
}

describe('agrupar la lista', () => {
  it('abre una sección por cada subcategoría', () => {
    const renglones = agruparParaLista([
      art('1', 'CAÑO', 'PLOMERIA'),
      art('2', 'TORNILLO', 'BULONERIA'),
    ])

    expect(encabezados(renglones)).toEqual(['seccion:PLOMERIA', 'seccion:BULONERIA'])
  })

  it('cuenta cuántos artículos tiene cada sección', () => {
    const renglones = agruparParaLista([art('1', 'A', 'X'), art('2', 'B', 'X'), art('3', 'C', 'Y')])
    const secciones = renglones.filter((r) => r.tipo === 'seccion')
    expect(secciones.map((s) => s.tipo === 'seccion' && s.cantidad)).toEqual([2, 1])
  })

  it('respeta la subdivisión que marcó la planilla', () => {
    const renglones = agruparParaLista([
      ...conSubdivision(1, 3, 'TORNILLO', 'TORNILLOS', '1/8'),
      ...conSubdivision(10, 4, 'TORNILLO', 'TORNILLOS', '5/32'),
    ])

    expect(encabezados(renglones)).toEqual([
      'seccion:TORNILLOS',
      'subseccion:1/8',
      'subseccion:5/32',
    ])
  })
})

describe('cuándo vale la pena abrir una subsección', () => {
  // El criterio es uno solo y lo dio el dueño mirando su propia lista: una
  // subsección se abre si agrupa tres o más. Con menos, el encabezado es el
  // nombre del artículo escrito arriba del artículo.

  it('con tres o más, se abre', () => {
    // Los tornillos 3/16 son diez medidas: ahí el encabezado es justamente lo
    // que deja recorrerlos.
    const renglones = agruparParaLista([
      ...conSubdivision(1, 3, 'TORNILLO', 'TORNILLOS', '3/16'),
      ...relleno(50, 6, 'ARANDELA', 'TORNILLOS'),
    ])

    expect(encabezados(renglones)).toContain('subseccion:3/16')
  })

  it('el calibre de un solo dígito también abre, porque es el nombre del grupo', () => {
    // Los Parker van por calibre: 4, 6, 7, 8. Son la numeración americana,
    // no milímetros. Pidiendo dos caracteres quedaban sin título justo esos
    // --el "3,5" de los Mitofix sí aparecía y el "3" no-- y la lista se veía
    // partida sin que se entendiera por qué.
    const renglones = agruparParaLista([
      ...conSubdivision(1, 7, 'TORNILLO PARKER', 'TORNILLOS PARKER', '4'),
      ...conSubdivision(50, 12, 'TORNILLO PARKER', 'TORNILLOS PARKER', '6'),
    ])

    expect(encabezados(renglones)).toContain('subseccion:4')
    expect(encabezados(renglones)).toContain('subseccion:6')
  })

  it('una letra sola sigue sin abrir: no dice nada', () => {
    const renglones = agruparParaLista([
      ...conSubdivision(1, 4, 'CAJA', 'CAJAS', 'A'),
      ...relleno(50, 6, 'CAJA RARA', 'CAJAS'),
    ])

    expect(encabezados(renglones)).not.toContain('subseccion:A')
  })

  it('con dos no se abre: suelen ser el frío y el cálido', () => {
    const renglones = agruparParaLista([
      ...conSubdivision(1, 2, 'LAMPARA CON FOTOCELULA', 'LAMPARAS ESPECIALES', 'FOTOCELULA'),
      ...relleno(50, 7, 'LAMPARA RARA', 'LAMPARAS ESPECIALES'),
    ])

    expect(encabezados(renglones)).not.toContain('subseccion:FOTOCELULA')
  })

  it('con dos SÍ se abre cuando el título dice algo que el artículo no dice', () => {
    // Las dos cintas de 3M se llaman "CINTA AISLADORA" a secas, igual que
    // las económicas de más arriba. Sin el título no hay forma de saber
    // cuál es cuál, así que acá el encabezado no es ruido: es el dato.
    const renglones = agruparParaLista([
      ...conSubdivision(1, 4, 'CINTA AISLADORA', 'CINTAS AISLANTES', 'ECONOMICA'),
      ...conSubdivision(50, 2, 'CINTA AISLADORA', 'CINTAS AISLANTES', '3M'),
    ])

    expect(encabezados(renglones)).toContain('subseccion:3M')
  })

  it('con uno tampoco', () => {
    const renglones = agruparParaLista([
      ...conSubdivision(1, 1, 'FLAPER CON VASO', 'SANITARIOS', 'CON VASO'),
      ...relleno(50, 8, 'CANILLA', 'SANITARIOS'),
    ])

    expect(encabezados(renglones)).not.toContain('subseccion:CON VASO')
  })

  it('no dibuja un encabezado arriba de un solo artículo, aunque el grupo llegue a tres', () => {
    // Pasa en la planilla: la misma subdivisión aparece suelta en tres tandas
    // distintas de la sección. Sumadas son tres, pero cada tanda es un
    // renglón y abrirle encabezado es escribirlo dos veces.
    const renglones = agruparParaLista([
      art('1', 'LAMPARA RARA A', 'LAMPARAS', 'RARA'),
      art('2', 'OTRA COSA', 'LAMPARAS'),
      art('3', 'LAMPARA RARA B', 'LAMPARAS', 'RARA'),
      art('4', 'OTRA COSA MAS', 'LAMPARAS'),
      art('5', 'LAMPARA RARA C', 'LAMPARAS', 'RARA'),
    ])

    expect(encabezados(renglones)).not.toContain('subseccion:RARA')
  })

  it('junta la misma subdivisión escrita de dos maneras para contarla', () => {
    // "LAMP. GOTA" en una tanda y "LAMP.GOTA" en la otra son cuatro lámparas
    // gota, no dos y dos. Contadas por separado ninguna llegaba al mínimo.
    const renglones = agruparParaLista([
      ...conSubdivision(1, 2, 'LAMP. GOTA MIÑON', 'LAMPARAS LED', 'LAMP. GOTA'),
      ...conSubdivision(10, 3, 'LAMP. VELITA', 'LAMPARAS LED', 'LAMP. VELITA'),
      ...conSubdivision(20, 2, 'LAMP.GOTA COLORES', 'LAMPARAS LED', 'LAMP.GOTA'),
    ])

    expect(encabezados(renglones)).toEqual([
      'seccion:LAMPARAS LED',
      'subseccion:GOTA',
      'subseccion:VELITA',
      'subseccion:GOTA',
    ])
  })

  it('no repite arriba lo que la sección ya dice', () => {
    // Abajo de "FLAPERS", una subsección "FL APER" no distingue nada: la
    // planilla trae la palabra partida y escrita igual que la sección.
    const renglones = agruparParaLista([
      ...conSubdivision(1, 6, 'FL APER C/ALETAS', 'FLAPERS', 'FL APER'),
    ])

    expect(encabezados(renglones)).toEqual(['seccion:FLAPERS'])
  })

  it('le saca a la subsección las palabras que la sección ya trae', () => {
    // Abajo de "DESTORNILLADORES BREMEN", la subdivisión "DESTORNILLADOR
    // PHILLIPS" se lee "PHILLIPS".
    const renglones = agruparParaLista([
      ...conSubdivision(
        1,
        14,
        'DESTORNILLADOR PHILLIPS',
        'DESTORNILLADORES BREMEN',
        'DESTORNILLADOR PHILLIPS',
      ),
    ])

    expect(encabezados(renglones)).toEqual([
      'seccion:DESTORNILLADORES BREMEN',
      'subseccion:PHILLIPS',
    ])
  })

  it('el punto pegado a la palabra no impide reconocerla', () => {
    // "LAMP." abajo de "LAMPARAS LED" tiene que taparse igual que "LAMP",
    // o la subsección queda "LAMP. BULBO" en vez de "BULBO".
    const renglones = agruparParaLista([
      ...conSubdivision(1, 5, 'LAMP. BULBO LED', 'LAMPARAS LED', 'LAMP. BULBO LED'),
    ])

    expect(encabezados(renglones)).toEqual(['seccion:LAMPARAS LED', 'subseccion:BULBO'])
  })

  it('no repite el encabezado cuando la planilla deja de marcar en el medio', () => {
    // Caso real de las lámparas: cinco bulbos marcados y después seis más sin
    // marcar. Los dos tramos se llaman "BULBO" y el segundo encabezado sobra.
    const renglones = agruparParaLista([
      ...conSubdivision(1, 5, 'LAMP. BULBO LED', 'LAMPARAS LED', 'LAMP. BULBO LED'),
      ...relleno(20, 6, 'LAMP. BULBO LED', 'LAMPARAS LED'),
    ])

    expect(encabezados(renglones)).toEqual(['seccion:LAMPARAS LED', 'subseccion:BULBO'])
  })

  it('no abre una subsección que no distingue nada de la sección', () => {
    // Abajo de "DESTORNILLADORES BREMEN" hay cuatro aislados que la planilla
    // marcó como "DESTORNILLADOR" a secas. Son cuatro, pero el encabezado no
    // separa nada de lo que tiene alrededor.
    const renglones = agruparParaLista([
      ...conSubdivision(
        1,
        4,
        'DESTORNILLADOR AISLADO',
        'DESTORNILLADORES BREMEN',
        'DESTORNILLADOR',
      ),
    ])

    expect(encabezados(renglones)).toEqual(['seccion:DESTORNILLADORES BREMEN'])
  })

  it('un artículo suelto cierra la subsección que venía abierta', () => {
    // La lista es plana: sin cerrar, las dos velitas que no llegaron al
    // mínimo quedaban abajo del encabezado "GOTA" y el encabezado pasaba a
    // decir algo falso.
    const renglones = agruparParaLista([
      ...conSubdivision(1, 2, 'LAMP. GOTA MIÑON', 'LAMPARAS LED', 'LAMP. GOTA'),
      ...conSubdivision(10, 2, 'LAMP. VELITA', 'LAMPARAS LED', 'LAMP. VELITA'),
      ...conSubdivision(20, 2, 'LAMP.GOTA COLORES', 'LAMPARAS LED', 'LAMP.GOTA'),
    ])

    // La segunda tanda de gotas vuelve a anunciarse, porque entre medio hubo
    // sueltos: no es la continuación de la de arriba.
    expect(encabezados(renglones)).toEqual([
      'seccion:LAMPARAS LED',
      'subseccion:GOTA',
      'subseccion:GOTA',
    ])
  })

  it('cuenta la subdivisión entera de la sección, no el tramo', () => {
    // Es el alcance que tendría renombrarla con el lápiz.
    const renglones = agruparParaLista([
      ...conSubdivision(1, 3, 'TORNILLO', 'TORNILLOS', '1/8'),
      ...conSubdivision(10, 4, 'ARANDELA', 'TORNILLOS', '5/32'),
      ...conSubdivision(20, 2, 'TUERCA', 'TORNILLOS', '1/8'),
    ])

    const primera = renglones.find((r) => r.tipo === 'subseccion')
    expect(primera?.tipo === 'subseccion' && primera.cantidad).toBe(5)
  })
})

describe('los cortes por calibre no se meten donde la medida es un peso', () => {
  // El calibre es el primer número de la medida y funciona en bulonería,
  // donde "8 x 1/2" es el calibre 8 de media pulgada. En una medida que es
  // un peso no hay calibre ninguno: el primer número de "1/8 KG" es parte de
  // la fracción, y leerlo como calibre parte la cola en pedazos.

  it('las colas por peso quedan juntas', () => {
    const renglones = agruparParaLista([
      conMedida('1', 'COLA A-20', 'ADHESIVOS', '1/8 KG'),
      conMedida('2', 'COLA A-20', 'ADHESIVOS', '200 GR'),
      conMedida('3', 'COLA A-20', 'ADHESIVOS', '1/4 KG'),
      conMedida('4', 'COLA A-20', 'ADHESIVOS', '1/2 KG'),
      conMedida('5', 'COLA A-20', 'ADHESIVOS', '20 x 1 KG'),
    ])

    expect(encabezados(renglones)).not.toContain('separador')
  })

  it('pero en bulonería sí se cortan', () => {
    // Acá el primer número ES el calibre: los del 8 van juntos y los del 10
    // aparte, que es como están en la lista de papel.
    const renglones = agruparParaLista([
      conMedida('1', 'TORNILLO', 'BULONERIA', '8 x 1/2'),
      conMedida('2', 'TORNILLO', 'BULONERIA', '8 x 3/4'),
      conMedida('3', 'TORNILLO', 'BULONERIA', '10 x 1/2'),
      conMedida('4', 'TORNILLO', 'BULONERIA', '10 x 3/4'),
    ])

    expect(encabezados(renglones)).toContain('separador')
  })
})

describe('el renglón en blanco que la planilla deja entre dos grupos', () => {
  // El dueño lo pidió así, mirando su propio Excel: "entre los discos Patrol
  // amarillos y los azules hay una fila en blanco directamente, que los
  // separa". Antes se les deducía un título del nombre del primer artículo
  // del tramo, y los que salían mal había que ir a corregirlos a mano.

  it('dibuja un hueco donde la planilla dejó la fila vacía', () => {
    const lista = [
      ...relleno(1, 3, 'DISCO PATROL AMARILLO', 'DISCOS'),
      conHueco(art('10', 'DISCO PATROL AZUL', 'DISCOS')),
      ...relleno(11, 2, 'DISCO PATROL AZUL', 'DISCOS'),
    ]

    expect(encabezados(agruparParaLista(lista))).toEqual(['seccion:DISCOS', 'separador'])
  })

  it('dibuja TODOS los huecos, no el primero', () => {
    const lista = [
      ...relleno(1, 2, 'LIJA', 'ABRASIVOS'),
      conHueco(art('10', 'TELA ESMERIL', 'ABRASIVOS')),
      conHueco(art('11', 'BANDA', 'ABRASIVOS')),
      conHueco(art('12', 'DISCO', 'ABRASIVOS')),
    ]

    expect(encabezados(agruparParaLista(lista))).toEqual([
      'seccion:ABRASIVOS',
      'separador',
      'separador',
      'separador',
    ])
  })

  it('no lo dibuja arriba del primer artículo de una sección', () => {
    // El título de la sección separa mucho más que un espacio. Los dos
    // juntos dejan el título flotando.
    const lista = [
      ...relleno(1, 2, 'CAÑO', 'PLOMERIA'),
      conHueco(art('10', 'TORNILLO', 'BULONERIA')),
      ...relleno(11, 2, 'TORNILLO', 'BULONERIA'),
    ]

    expect(encabezados(agruparParaLista(lista))).toEqual(['seccion:PLOMERIA', 'seccion:BULONERIA'])
  })

  it('no va arriba de una subsección con título: el título ya separa', () => {
    // Los dos juntos dejan el título flotando. El aire es para los grupos
    // que la lista separa SIN ponerles nombre.
    const lista = [
      ...conSubdivision(1, 3, 'TORNILLO', 'TORNILLOS', '1/8'),
      conHueco(art('10', 'TORNILLO', 'TORNILLOS', '5/32')),
      ...conSubdivision(11, 3, 'TORNILLO', 'TORNILLOS', '5/32'),
    ]

    expect(encabezados(agruparParaLista(lista))).toEqual([
      'seccion:TORNILLOS',
      'subseccion:1/8',
      'subseccion:5/32',
    ])
  })

  it('sí lo dibuja adentro de una subsección con título', () => {
    // La planilla parte la misma medida en dos tandas: el título no se
    // repite, pero el hueco que las separa existe igual.
    const lista = [
      ...conSubdivision(1, 3, 'TORNILLO', 'TORNILLOS', '1/8'),
      conHueco(art('10', 'TORNILLO LARGO', 'TORNILLOS', '1/8')),
    ]

    expect(encabezados(agruparParaLista(lista))).toEqual([
      'seccion:TORNILLOS',
      'subseccion:1/8',
      'separador',
    ])
  })

  it('no agrupa nada por su cuenta: sin hueco, la sección va de corrido', () => {
    // Lo que antes abría tres subsecciones deducidas —las lijas, las telas y
    // los discos de "DRAGO GUSTAVO"— hoy no abre ninguna. La planilla no lo
    // separó, así que no se separa.
    const lista = [
      ...relleno(1, 3, 'LIJA AL AGUA', 'DRAGO GUSTAVO'),
      ...relleno(10, 4, 'TELA ESMERIL', 'DRAGO GUSTAVO'),
      ...relleno(20, 3, 'DISCO DE LIJA', 'DRAGO GUSTAVO'),
    ]

    expect(encabezados(agruparParaLista(lista))).toEqual(['seccion:DRAGO GUSTAVO'])
  })

  it('cada artículo aparece una sola vez y en el orden en que llegó', () => {
    const lista = [
      ...relleno(1, 4, 'LIJA', 'D'),
      conHueco(art('10', 'TELA', 'D')),
      ...relleno(11, 4, 'TELA', 'D'),
    ]
    const renglones = agruparParaLista(lista)
    const articulos = renglones.filter((r) => r.tipo === 'articulo')

    expect(articulos).toHaveLength(lista.length)
    expect(articulos.map((r) => (r.tipo === 'articulo' ? r.articulo.codigoInterno : ''))).toEqual(
      lista.map((a) => a.codigoInterno),
    )
  })

  it('las claves no se repiten: React las necesita únicas', () => {
    const lista = [
      ...relleno(1, 4, 'LIJA', 'D'),
      conHueco(art('10', 'TELA', 'D')),
      conHueco(art('11', 'LIJA', 'D')),
      ...conSubdivision(20, 3, 'TORNILLO', 'TORNILLOS', '1/8'),
    ]
    const claves = agruparParaLista(lista).map((r) => r.clave)
    expect(new Set(claves).size).toBe(claves.length)
  })

  it('aguanta una lista vacía', () => {
    expect(agruparParaLista([])).toEqual([])
  })
})

describe('los artículos que no tienen categoría', () => {
  it('van de corrido, sin encabezado', () => {
    // Un "Sin sección" arriba es un título que no dice nada y ocupa el
    // lugar de uno que sí.
    const renglones = agruparParaLista([
      art('1', 'ANAFE DE 1 HORNALLA', null),
      art('2', 'ANAFE DE 2 HORNALLAS', null),
      art('3', 'CAÑO', 'PLOMERIA'),
    ])

    expect(encabezados(renglones)).toEqual(['seccion:PLOMERIA'])
    expect(renglones.filter((r) => r.tipo === 'articulo')).toHaveLength(3)
  })

  it('el hueco entre grupos se sigue dibujando', () => {
    const renglones = agruparParaLista([art('1', 'ANAFE', null), conHueco(art('2', 'FAROL', null))])

    expect(encabezados(renglones)).toEqual(['separador'])
  })
})

describe('el corte donde cambia el calibre', () => {
  // La planilla separa los tramos que ella quiso, pero en las secciones
  // largas de bulonería no siempre lo hizo: los Parker del 4 y los del 6
  // venían de corrido, cincuenta renglones sin un respiro.

  it('corta donde el primer número de la medida cambia', () => {
    const lista = [
      conMedida('1', 'TORNILLO', 'PARKER', '4 x 1/4'),
      conMedida('2', 'TORNILLO', 'PARKER', '4 x 3/8'),
      conMedida('3', 'TORNILLO', 'PARKER', '6 x 1/4'),
      conMedida('4', 'TORNILLO', 'PARKER', '6 x 3/8'),
    ]

    expect(encabezados(agruparParaLista(lista))).toEqual(['seccion:PARKER', 'separador'])
  })

  it('entiende el calibre con coma', () => {
    // Los Mitofix van en 2,5 / 3 / 3,5 / 4 / 4,5.
    const lista = [
      conMedida('1', 'MITOFIX', 'MITOFIX', '3 x 12'),
      conMedida('2', 'MITOFIX', 'MITOFIX', '3 x 16'),
      conMedida('3', 'MITOFIX', 'MITOFIX', '3,5 x 16'),
      conMedida('4', 'MITOFIX', 'MITOFIX', '3,5 x 20'),
    ]

    expect(encabezados(agruparParaLista(lista))).toEqual(['seccion:MITOFIX', 'separador'])
  })

  it('corta aunque de un lado haya uno solo', () => {
    // El 2,5 de los Mitofix es uno solo y hay que verlo igual.
    const lista = [
      conMedida('1', 'MITOFIX', 'MITOFIX', '2,5 x 16'),
      conMedida('2', 'MITOFIX', 'MITOFIX', '3 x 12'),
      conMedida('3', 'MITOFIX', 'MITOFIX', '3 x 16'),
    ]

    expect(encabezados(agruparParaLista(lista))).toEqual(['seccion:MITOFIX', 'separador'])
  })

  it('no corta donde cada artículo tiene su propia medida', () => {
    // Las herramientas y los accesorios: ningún calibre agrupa nada, y
    // cortando en cada cambio la lista quedaría toda hueco.
    const lista = [
      conMedida('1', 'PINZA', 'HERRAMIENTAS', '6 pulg'),
      conMedida('2', 'TENAZA', 'HERRAMIENTAS', '8 pulg'),
      conMedida('3', 'ALICATE', 'HERRAMIENTAS', '10 pulg'),
    ]

    expect(encabezados(agruparParaLista(lista))).toEqual(['seccion:HERRAMIENTAS'])
  })

  it('no corta arriba del primero de una sección', () => {
    const lista = [
      conMedida('1', 'CAÑO', 'PLOMERIA', '1/2'),
      conMedida('2', 'CAÑO', 'PLOMERIA', '1/2'),
      conMedida('3', 'TORNILLO', 'PARKER', '4 x 1'),
      conMedida('4', 'TORNILLO', 'PARKER', '4 x 2'),
    ]

    expect(encabezados(agruparParaLista(lista))).toEqual(['seccion:PLOMERIA', 'seccion:PARKER'])
  })

  it('los que no tienen medida no cortan nada', () => {
    const lista = [
      art('1', 'ALGO', 'VARIOS'),
      art('2', 'OTRO', 'VARIOS'),
      art('3', 'MAS', 'VARIOS'),
    ]

    expect(encabezados(agruparParaLista(lista))).toEqual(['seccion:VARIOS'])
  })
})
