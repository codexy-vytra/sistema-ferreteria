import { describe, expect, it } from 'vitest'
import { moverBloque, PASO, type Ordenable } from './orden-de-la-lista'

/** Una lista repartida como la deja la migración: de a mil. */
function lista(cuantos: number): Ordenable[] {
  return Array.from({ length: cuantos }, (_, i) => ({ id: `p${i + 1}`, orden: (i + 1) * PASO }))
}

/** Cómo queda la lista después de aplicar los cambios. */
function comoQueda(original: Ordenable[], cambios: { id: string; orden: number }[]): string[] {
  const nuevo = new Map(cambios.map((c) => [c.id, c.orden]))
  return [...original]
    .map((a) => ({ ...a, orden: nuevo.get(a.id) ?? a.orden }))
    .sort((a, b) => a.orden - b.orden)
    .map((a) => a.id)
}

describe('mover un bloque de la lista', () => {
  it('lo pone justo delante del que se le indica', () => {
    const l = lista(6)
    const cambios = moverBloque(l, ['p5', 'p6'], 'p2')

    expect(comoQueda(l, cambios)).toEqual(['p1', 'p5', 'p6', 'p2', 'p3', 'p4'])
  })

  it('lo manda al final cuando no se le indica ninguno', () => {
    const l = lista(5)
    const cambios = moverBloque(l, ['p1', 'p2'], null)

    expect(comoQueda(l, cambios)).toEqual(['p3', 'p4', 'p5', 'p1', 'p2'])
  })

  it('lo pone primero', () => {
    const l = lista(5)
    const cambios = moverBloque(l, ['p4'], 'p1')

    expect(comoQueda(l, cambios)).toEqual(['p4', 'p1', 'p2', 'p3', 'p5'])
  })

  it('escribe SOLO el bloque cuando hay lugar entre los vecinos', () => {
    // Es el motivo de repartir de a mil: mover sesenta artículos no puede
    // costar reescribir los siete mil que vienen después, porque a cada uno
    // le sube el `rev` y le manda un delta a las otras dos PCs.
    const l = lista(500)
    const cambios = moverBloque(l, ['p400', 'p401', 'p402'], 'p10')

    expect(cambios).toHaveLength(3)
  })

  it('reparte todo de nuevo solo cuando no entra', () => {
    // Dos vecinos pegados, sin un solo número libre entre medio.
    const l: Ordenable[] = [
      { id: 'a', orden: 10 },
      { id: 'b', orden: 11 },
      { id: 'c', orden: 50 },
    ]
    const cambios = moverBloque(l, ['c'], 'b')

    expect(comoQueda(l, cambios)).toEqual(['a', 'c', 'b'])
    // Tuvo que tocar a más que el bloque, y eso está bien: es la salida
    // honesta frente a apretar los valores hasta que dos queden iguales.
    expect(cambios.length).toBeGreaterThan(1)
  })

  it('el bloque queda en el orden en que se lo pasa', () => {
    const l = lista(5)
    const cambios = moverBloque(l, ['p3', 'p1'], 'p5')

    expect(comoQueda(l, cambios)).toEqual(['p2', 'p4', 'p3', 'p1', 'p5'])
  })

  it('no devuelve a los que ya estaban en su lugar', () => {
    const l = lista(5)
    // Mover p1 delante de p2 es dejarlo donde está.
    expect(moverBloque(l, ['p1'], 'p2')).toEqual([])
  })

  it('mover algo delante de sí mismo no es mover nada', () => {
    const l = lista(5)
    expect(moverBloque(l, ['p2', 'p3'], 'p3')).toEqual([])
  })

  it('un bloque vacío no hace nada', () => {
    expect(moverBloque(lista(5), [], 'p2')).toEqual([])
  })

  it('un destino que no existe no hace nada', () => {
    expect(moverBloque(lista(5), ['p1'], 'fantasma')).toEqual([])
  })

  it('después de mover, los órdenes siguen siendo todos distintos', () => {
    // Dos artículos con el mismo orden hacen que la lista se baraje sola
    // entre una carga y la siguiente.
    let l = lista(40)
    for (const [bloque, destino] of [
      [['p10', 'p11', 'p12'], 'p3'],
      [['p1'], null],
      [['p39', 'p40'], 'p20'],
      [['p5', 'p6'], 'p39'],
    ] as const) {
      const cambios = moverBloque(l, bloque, destino)
      const nuevo = new Map(cambios.map((c) => [c.id, c.orden]))
      l = l
        .map((a) => ({ ...a, orden: nuevo.get(a.id) ?? a.orden }))
        .sort((a, b) => a.orden - b.orden)

      expect(new Set(l.map((a) => a.orden)).size).toBe(l.length)
    }
  })
})
