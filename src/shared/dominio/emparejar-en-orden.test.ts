import { describe, expect, it } from 'vitest'
import { emparejarEnOrden } from './emparejar-en-orden'

/** El resultado leído como pares `izquierda->derecha`, ordenado. */
const pares = (m: Map<number, number>) =>
  [...m].sort((a, b) => a[0] - b[0]).map(([i, d]) => `${i}->${d}`)

describe('emparejar dos listas en orden', () => {
  it('empareja dos listas iguales una a una', () => {
    const m = emparejarEnOrden(['a', 'b', 'c'], ['a', 'b', 'c'])
    expect(pares(m)).toEqual(['0->0', '1->1', '2->2'])
  })

  it('saltea lo que sobra de un lado y sigue alineado', () => {
    // La planilla trae un título que la base no cargó.
    const m = emparejarEnOrden(['a', 'titulo', 'b', 'c'], ['a', 'b', 'c'])
    expect(pares(m)).toEqual(['0->0', '2->1', '3->2'])
  })

  it('saltea lo que sobra del otro lado', () => {
    const m = emparejarEnOrden(['a', 'b'], ['a', 'nuevo', 'b'])
    expect(pares(m)).toEqual(['0->0', '1->2'])
  })

  it('empareja por posición lo que cambió de nombre entre dos anclas', () => {
    // El caso real: "BCAS" pasó a "BLANCA" y la medida se fue a su columna,
    // así que el nombre no sirve. Lo ubica estar entre dos que sí coinciden.
    const m = emparejarEnOrden(
      ['ancla1', 'viejo1', 'viejo2', 'ancla2'],
      ['ancla1', 'nuevo1', 'nuevo2', 'ancla2'],
    )
    expect(pares(m)).toEqual(['0->0', '1->1', '2->2', '3->3'])
  })

  it('no empareja un tramo de largos distintos sin anclas adentro', () => {
    // Dos de un lado y tres del otro, sin forma de saber cuál sobra: se
    // dejan afuera. Un dato en el producto equivocado es peor que ninguno.
    const m = emparejarEnOrden(
      ['ancla1', 'x1', 'x2', 'ancla2'],
      ['ancla1', 'y1', 'y2', 'y3', 'ancla2'],
    )
    expect(pares(m)).toEqual(['0->0', '3->4'])
  })

  it('el desfasaje se acumula sin perder la alineación', () => {
    // Lo que rompía el corrimiento fijo: cada tanto aparece una fila de más,
    // y hacia el final la diferencia ya es grande.
    const base = Array.from({ length: 60 }, (_, i) => `art${i}`)
    const planilla: string[] = []
    base.forEach((n, i) => {
      if (i % 10 === 0) planilla.push(`titulo${i}`)
      planilla.push(n)
    })

    const m = emparejarEnOrden(planilla, base)
    // Los 60 artículos encuentran el suyo, estén al principio o al final.
    expect(m.size).toBe(60)
    expect(m.get(planilla.indexOf('art0'))).toBe(0)
    expect(m.get(planilla.indexOf('art59'))).toBe(59)
  })

  it('un nombre repetido no sirve de ancla, pero no arruina el tramo', () => {
    // "CINTA PAPEL BLANCA 903" son cinco productos con el mismo nombre: no
    // se puede saber cuál es cuál por el nombre, pero sí por la posición.
    const m = emparejarEnOrden(
      ['inicio', 'cinta', 'cinta', 'cinta', 'final'],
      ['inicio', 'cinta', 'cinta', 'cinta', 'final'],
    )
    expect(pares(m)).toEqual(['0->0', '1->1', '2->2', '3->3', '4->4'])
  })

  it('no cruza las anclas: si una está fuera de orden, la deja afuera', () => {
    // Dos listas en el mismo orden no pueden tener anclas cruzadas. La que
    // cruza está mal puesta y torcería todo el tramo.
    const m = emparejarEnOrden(['a', 'b', 'c'], ['b', 'a', 'c'])
    const comoPares = pares(m)
    expect(comoPares).toContain('2->2')
    // No puede haber emparejado 'a' y 'b' las dos: eso sería un cruce.
    expect(comoPares.includes('0->1') && comoPares.includes('1->0')).toBe(false)
  })

  it('aguanta listas vacías', () => {
    expect(emparejarEnOrden([], []).size).toBe(0)
    expect(emparejarEnOrden(['a'], []).size).toBe(0)
    expect(emparejarEnOrden([], ['a']).size).toBe(0)
  })

  it('cada índice se usa una sola vez de cada lado', () => {
    const izq = ['a', 'b', 'x', 'c', 'd', 'x', 'e']
    const der = ['a', 'b', 'c', 'z', 'd', 'e']
    const m = emparejarEnOrden(izq, der)

    expect(new Set(m.keys()).size).toBe(m.size)
    expect(new Set(m.values()).size).toBe(m.size)
  })

  it('los pares respetan el orden: nunca van para atrás', () => {
    const izq = ['a', 'uno', 'b', 'dos', 'tres', 'c']
    const der = ['a', 'UNO', 'b', 'DOS', 'TRES', 'c']
    const ordenados = [...emparejarEnOrden(izq, der)].sort((a, b) => a[0] - b[0])

    for (let i = 1; i < ordenados.length; i++) {
      expect(ordenados[i]![1]).toBeGreaterThan(ordenados[i - 1]![1])
    }
  })
})
