import { describe, expect, it } from 'vitest'
import { pinturaDelProducto } from './pintura-del-producto'

/** El contraste entre dos colores, como lo mide la norma de accesibilidad. */
function contraste(a: string, b: string): number {
  const luz = (hex: string) => {
    const canal = (desde: number) => {
      const v = parseInt(hex.slice(desde, desde + 2), 16) / 255
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)
    }
    return 0.2126 * canal(1) + 0.7152 * canal(3) + 0.0722 * canal(5)
  }
  const [alta, baja] = [luz(a), luz(b)].sort((x, y) => y - x)
  return (alta! + 0.05) / (baja! + 0.05)
}

describe('cómo se pinta la celda del producto', () => {
  it('usa el color del Excel tal cual, sin retocarlo', () => {
    // El verde agua de las telas de esmeril tiene que seguir siendo ESE
    // verde: aclararlo lo vuelve indistinguible del de al lado.
    expect(pinturaDelProducto('#ccffcc')?.fondo).toBe('#ccffcc')
    expect(pinturaDelProducto('#ffff00')?.fondo).toBe('#ffff00')
    expect(pinturaDelProducto('#993366')?.fondo).toBe('#993366')
  })

  it('pone letra negra sobre los claros', () => {
    for (const claro of ['#ffff00', '#ccffcc', '#ffff99', '#00ff00']) {
      expect(pinturaDelProducto(claro)!.letra, claro).toBe('#111827')
    }
  })

  it('pone letra blanca sobre los oscuros', () => {
    // El negro con el que están marcadas las cintas para rejas, y el bordó.
    for (const oscuro of ['#000000', '#993366', '#7f1d1d', '#0000ff']) {
      expect(pinturaDelProducto(oscuro)!.letra, oscuro).toBe('#ffffff')
    }
  })

  it('la letra que elige es siempre la que más contrasta', () => {
    const colores = ['#ffff00', '#000000', '#993366', '#00ff00', '#ccffcc', '#808080', '#0000ff']
    for (const c of colores) {
      const { fondo, letra } = pinturaDelProducto(c)!
      const otra = letra === '#ffffff' ? '#111827' : '#ffffff'
      expect(contraste(fondo, letra), c).toBeGreaterThanOrEqual(contraste(fondo, otra))
    }
  })

  it('lo que elige se lee de verdad', () => {
    // Tres a uno es el piso. Los claros y los oscuros pasan holgados el 4,5
    // de la norma; los del medio --un verde como el #339966-- no llegan con
    // NINGUNA de las dos letras, y el tono no se toca porque es el dato. Lo
    // mejor posible sin cambiarlo es lo que se elige.
    for (const c of ['#ffff00', '#000000', '#993366', '#ccffcc', '#339966', '#ffcc00']) {
      const { fondo, letra } = pinturaDelProducto(c)!
      expect(contraste(fondo, letra), c).toBeGreaterThanOrEqual(3)
    }
  })

  it('no pinta nada si no hay color', () => {
    expect(pinturaDelProducto(null)).toBeNull()
  })

  it('no pinta nada si el valor no es un color', () => {
    // Quedaron nombres viejos dando vueltas en listas exportadas a mano.
    expect(pinturaDelProducto('amarillo')).toBeNull()
    expect(pinturaDelProducto('')).toBeNull()
    expect(pinturaDelProducto('#fff')).toBeNull()
    expect(pinturaDelProducto('#gggggg')).toBeNull()
  })

  it('le da igual cómo esté escrito el hexadecimal', () => {
    expect(pinturaDelProducto('#CCFFCC')?.fondo).toBe('#ccffcc')
    expect(pinturaDelProducto('  #ccffcc ')?.fondo).toBe('#ccffcc')
  })
})

describe('cuando la planilla dice con qué letra escribirlo', () => {
  it('le hace caso aunque la cuenta diga otra cosa', () => {
    // El rojo de la cinta antideslizante: las dos letras contrastan casi
    // igual, así que la cuenta elige la negra por nada y el renglón queda
    // ilegible. La planilla ya lo resolvió escribiéndolo en blanco.
    expect(pinturaDelProducto('#ff0000')!.letra).toBe('#111827')
    expect(pinturaDelProducto('#ff0000', '#ffffff')!.letra).toBe('#ffffff')
  })

  it('si no dice nada, elige la que más contrasta', () => {
    expect(pinturaDelProducto('#ffff00', null)!.letra).toBe('#111827')
    expect(pinturaDelProducto('#000000', null)!.letra).toBe('#ffffff')
  })

  it('lo que no es un color se ignora y se vuelve a la cuenta', () => {
    expect(pinturaDelProducto('#ffff00', 'blanco')!.letra).toBe('#111827')
    expect(pinturaDelProducto('#ffff00', '')!.letra).toBe('#111827')
  })
})
