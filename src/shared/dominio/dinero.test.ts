import { describe, expect, it } from 'vitest'
import { Dinero, DineroInvalidoError, sumarDinero } from './dinero'

describe('Dinero', () => {
  describe('construcción', () => {
    it('acepta strings decimales', () => {
      expect(Dinero.desde('1234.50').aString()).toBe('1234.50')
    })

    it('acepta enteros como string', () => {
      expect(Dinero.desde('1000').aString()).toBe('1000.00')
    })

    it('acepta negativos', () => {
      expect(Dinero.desde('-250.75').aString()).toBe('-250.75')
    })

    it('ignora espacios alrededor', () => {
      expect(Dinero.desde('  99.90  ').aString()).toBe('99.90')
    })

    it('es idempotente sobre otro Dinero', () => {
      const d = Dinero.desde('15.25')
      expect(Dinero.desde(d)).toBe(d)
    })

    it('rechaza texto que no es un número', () => {
      expect(() => Dinero.desde('consultar')).toThrow(DineroInvalidoError)
    })

    it('rechaza el string vacío', () => {
      expect(() => Dinero.desde('')).toThrow(DineroInvalidoError)
      expect(() => Dinero.desde('   ')).toThrow(DineroInvalidoError)
    })

    it('rechaza infinitos y NaN', () => {
      expect(() => Dinero.desde('Infinity')).toThrow(DineroInvalidoError)
      expect(() => Dinero.desde('NaN')).toThrow(DineroInvalidoError)
    })

    it('cero() es cero', () => {
      expect(Dinero.cero().aString()).toBe('0.00')
      expect(Dinero.cero().esCero()).toBe(true)
    })
  })

  describe('desdeCentavos', () => {
    it('convierte centavos enteros a pesos', () => {
      expect(Dinero.desdeCentavos(123450).aString()).toBe('1234.50')
      expect(Dinero.desdeCentavos(1).aString()).toBe('0.01')
      expect(Dinero.desdeCentavos(0).aString()).toBe('0.00')
    })

    it('soporta negativos (un vuelto, un ajuste)', () => {
      expect(Dinero.desdeCentavos(-500).aString()).toBe('-5.00')
    })

    it('rechaza no enteros en vez de redondear en silencio', () => {
      expect(() => Dinero.desdeCentavos(100.5)).toThrow(DineroInvalidoError)
    })

    it('rechaza números fuera del rango entero seguro', () => {
      expect(() => Dinero.desdeCentavos(Number.MAX_SAFE_INTEGER + 2)).toThrow(DineroInvalidoError)
    })

    it('ida y vuelta por centavos no pierde nada', () => {
      const d = Dinero.desde('8745.33')
      expect(Dinero.desdeCentavos(d.aCentavos()).aString()).toBe('8745.33')
    })
  })

  describe('aritmética exacta', () => {
    it('suma sin el error clásico del punto flotante', () => {
      // 0.1 + 0.2 === 0.30000000000000004 con number.
      expect(Dinero.desde('0.1').sumar('0.2').aString()).toBe('0.30')
    })

    it('acumula 1000 veces un centavo sin desviarse', () => {
      let total = Dinero.cero()
      for (let i = 0; i < 1000; i++) total = total.sumar('0.01')
      expect(total.aString()).toBe('10.00')
    })

    it('resta', () => {
      expect(Dinero.desde('1000').restar('249.99').aString()).toBe('750.01')
    })

    it('multiplica por una cantidad entera', () => {
      expect(Dinero.desde('15.50').multiplicarPor(3).aString()).toBe('46.50')
    })

    it('multiplica por una cantidad fraccionada (metros de cable)', () => {
      expect(Dinero.desde('1250.00').multiplicarPor('2.5').aString()).toBe('3125.00')
    })

    it('divide', () => {
      expect(Dinero.desde('100').dividirPor(3).redondearAPrecio().aString()).toBe('33.33')
    })

    it('rechaza dividir por cero', () => {
      expect(() => Dinero.desde('100').dividirPor(0)).toThrow(DineroInvalidoError)
    })

    it('niega y toma valor absoluto', () => {
      expect(Dinero.desde('50').negar().aString()).toBe('-50.00')
      expect(Dinero.desde('-50').valorAbsoluto().aString()).toBe('50.00')
    })

    it('no redondea intermedio: la precisión se conserva hasta el final', () => {
      // Tres tercios de 100 vuelven a dar exactamente 100 si no se redondea en el camino.
      const tercio = Dinero.desde('100').dividirPor(3)
      expect(tercio.multiplicarPor(3).aString()).toBe('100.00')
    })
  })

  describe('porcentajes', () => {
    it('aumentar suma el porcentaje al total', () => {
      expect(Dinero.desde('1000').aumentar('0.21').aString()).toBe('1210.00')
    })

    it('descontar resta el porcentaje del total', () => {
      expect(Dinero.desde('1000').descontar('0.10').aString()).toBe('900.00')
    })

    it('porcentaje devuelve solo la parte proporcional', () => {
      expect(Dinero.desde('1000').porcentaje('0.21').aString()).toBe('210.00')
    })

    it('encadena markup e IVA como lo hace el motor de precios', () => {
      // costo 1000 -> +IVA 21% = 1210 -> +markup 45% = 1754,50
      const resultado = Dinero.desde('1000').aumentar('0.21').aumentar('0.45')
      expect(resultado.aString()).toBe('1754.50')
    })

    it('aumentar y descontar el mismo porcentaje NO vuelve al original', () => {
      // Es matemáticamente correcto y conviene tenerlo fijado como test:
      // 1000 +10% = 1100, y 1100 -10% = 990, no 1000.
      expect(Dinero.desde('1000').aumentar('0.10').descontar('0.10').aString()).toBe('990.00')
    })
  })

  describe('redondeo a precio y a costo', () => {
    it('precio usa 2 decimales con half-up', () => {
      expect(Dinero.desde('10.005').redondearAPrecio().aString()).toBe('10.01')
      expect(Dinero.desde('10.004').redondearAPrecio().aString()).toBe('10.00')
    })

    it('half-up también sobre negativos se aleja del cero', () => {
      expect(Dinero.desde('-10.005').redondearAPrecio().aString()).toBe('-10.01')
    })

    it('costo conserva 4 decimales (bulonería unitaria)', () => {
      expect(Dinero.desde('0.0375').aStringCosto()).toBe('0.0375')
      expect(Dinero.desde('0.03754').aStringCosto()).toBe('0.0375')
      expect(Dinero.desde('0.03755').aStringCosto()).toBe('0.0376')
    })

    it('un costo chico no se pierde al redondear a precio', () => {
      // Esto documenta por qué los costos NO se guardan con 2 decimales.
      expect(Dinero.desde('0.0375').redondearAPrecio().aString()).toBe('0.04')
      expect(Dinero.desde('0.0375').aStringCosto()).toBe('0.0375')
    })
  })

  describe('redondeo comercial al paso', () => {
    it('MAS_CERCANO al paso de 10', () => {
      expect(Dinero.desde('1754.50').redondearAPaso('10', 'MAS_CERCANO').aString()).toBe('1750.00')
      expect(Dinero.desde('1755.00').redondearAPaso('10', 'MAS_CERCANO').aString()).toBe('1760.00')
      expect(Dinero.desde('1237.43').redondearAPaso('10', 'MAS_CERCANO').aString()).toBe('1240.00')
    })

    it('MAS_CERCANO al paso de 50', () => {
      expect(Dinero.desde('1237.43').redondearAPaso('50', 'MAS_CERCANO').aString()).toBe('1250.00')
      expect(Dinero.desde('1224.00').redondearAPaso('50', 'MAS_CERCANO').aString()).toBe('1200.00')
    })

    it('ARRIBA siempre sube al próximo múltiplo', () => {
      expect(Dinero.desde('1201.00').redondearAPaso('100', 'ARRIBA').aString()).toBe('1300.00')
      expect(Dinero.desde('1200.00').redondearAPaso('100', 'ARRIBA').aString()).toBe('1200.00')
    })

    it('ABAJO siempre baja al múltiplo anterior', () => {
      expect(Dinero.desde('1299.00').redondearAPaso('100', 'ABAJO').aString()).toBe('1200.00')
    })

    it('TERMINACION_9 deja el precio psicológico en pesos enteros', () => {
      expect(Dinero.desde('1237.00').redondearAPaso('100', 'TERMINACION_9').aString()).toBe('1299.00')
      expect(Dinero.desde('1237.00').redondearAPaso('10', 'TERMINACION_9').aString()).toBe('1239.00')
    })

    it('TERMINACION_9 con paso menor a un peso sí baja al centavo', () => {
      expect(Dinero.desde('1.23').redondearAPaso('0.50', 'TERMINACION_9').aString()).toBe('1.49')
    })

    it('SIN_REDONDEO solo normaliza a 2 decimales', () => {
      expect(Dinero.desde('1237.434').redondearAPaso('10', 'SIN_REDONDEO').aString()).toBe('1237.43')
    })

    it('un paso de cero o negativo no rompe: cae a redondeo de precio', () => {
      expect(Dinero.desde('1237.43').redondearAPaso('0', 'MAS_CERCANO').aString()).toBe('1237.43')
      expect(Dinero.desde('1237.43').redondearAPaso('-5', 'MAS_CERCANO').aString()).toBe('1237.43')
    })

    it('un paso de 1 redondea al peso entero', () => {
      expect(Dinero.desde('1237.43').redondearAPaso('1', 'MAS_CERCANO').aString()).toBe('1237.00')
      expect(Dinero.desde('1237.60').redondearAPaso('1', 'MAS_CERCANO').aString()).toBe('1238.00')
    })
  })

  describe('comparación', () => {
    it('detecta cero, positivo y negativo', () => {
      expect(Dinero.cero().esCero()).toBe(true)
      expect(Dinero.cero().esPositivo()).toBe(false)
      expect(Dinero.cero().esNegativo()).toBe(false)
      expect(Dinero.desde('0.01').esPositivo()).toBe(true)
      expect(Dinero.desde('-0.01').esNegativo()).toBe(true)
    })

    it('compara importes', () => {
      const a = Dinero.desde('100.00')
      expect(a.esIgualA('100')).toBe(true)
      expect(a.esMayorQue('99.99')).toBe(true)
      expect(a.esMenorQue('100.01')).toBe(true)
      expect(a.esMayorOIgualQue('100')).toBe(true)
      expect(a.comparar('50')).toBe(1)
      expect(a.comparar('100')).toBe(0)
      expect(a.comparar('200')).toBe(-1)
    })
  })

  describe('serialización', () => {
    it('aString es el formato canónico de transporte', () => {
      expect(Dinero.desde('1234.5').aString()).toBe('1234.50')
    })

    it('JSON.stringify produce un string, nunca un number', () => {
      const json = JSON.stringify({ total: Dinero.desde('1234.50') })
      expect(json).toBe('{"total":"1234.50"}')
      expect(json).not.toContain('1234.5,')
    })

    it('aStringExacto conserva la precisión intermedia', () => {
      expect(Dinero.desde('100').dividirPor(3).aStringExacto()).toMatch(/^33\.3333/)
    })

    it('sobrevive una ida y vuelta por JSON sin perder centavos', () => {
      const original = Dinero.desde('99999999.99')
      const recuperado = Dinero.desde(JSON.parse(JSON.stringify(original)) as string)
      expect(recuperado.esIgualA(original)).toBe(true)
    })
  })

  describe('inmutabilidad', () => {
    it('las operaciones no mutan el original', () => {
      const original = Dinero.desde('100.00')
      original.sumar('50').multiplicarPor(2).descontar('0.10')
      expect(original.aString()).toBe('100.00')
    })
  })

  describe('sumarDinero', () => {
    it('suma una lista', () => {
      expect(sumarDinero(['10.10', '20.20', '30.30']).aString()).toBe('60.60')
    })

    it('una lista vacía da cero', () => {
      expect(sumarDinero([]).aString()).toBe('0.00')
    })

    it('el total es la suma de los subtotales YA redondeados, no el redondeo de la suma', () => {
      // Esta distinción es la que hace que el ticket cierre. Con tres líneas de
      // $10,005 cada una, los dos caminos dan resultados distintos:
      //
      //   suma de redondeados:  10,01 + 10,01 + 10,01 = 30,03   <- el ticket
      //   redondeo de la suma:  30,015 -> 30,02                 <- un peso de diferencia
      //
      // El cliente paga la suma de lo que ve en cada línea, así que gana el primero.
      const exactas = [Dinero.desde('10.005'), Dinero.desde('10.005'), Dinero.desde('10.005')]
      const redondeadas = exactas.map((l) => l.redondearAPrecio())

      expect(redondeadas.map((l) => l.aString())).toEqual(['10.01', '10.01', '10.01'])
      expect(sumarDinero(redondeadas).aString()).toBe('30.03')
      expect(sumarDinero(exactas).aString()).toBe('30.02')
    })

    it('calcula una venta real de mostrador', () => {
      // 1 válvula de mochila + 15 tarugos del 6 + 15 tornillos para tarugo del 6.
      const lineas = [
        Dinero.desde('15000.00').multiplicarPor(1).redondearAPrecio(),
        Dinero.desde('33.33').multiplicarPor(15).redondearAPrecio(),
        Dinero.desde('66.67').multiplicarPor(15).redondearAPrecio(),
      ]
      expect(lineas.map((l) => l.aString())).toEqual(['15000.00', '499.95', '1000.05'])
      expect(sumarDinero(lineas).aString()).toBe('16500.00')
    })
  })
})
