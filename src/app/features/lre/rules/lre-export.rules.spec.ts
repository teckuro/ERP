import { construirBorradorLre, generarCsvLre, mapearTrabajadorALre, puedeDescargarLre } from './lre-export.rules';
import { generarFormatoOficialLre } from './lre-formato-oficial.rules';

describe('lre-export.rules', () => {
  const trabajadorBase = {
    idLiquidacionTrabajador: 1,
    rut: '11.111.111-1',
    nombreTrabajador: 'Ana Pérez',
  } as never;

  it('construye borrador con códigos LRE oficiales', () => {
    const borrador = construirBorradorLre({
      periodo: '2026-06',
      empresaNombre: 'Demo',
      idLiquidacionPeriodo: 1,
      versionLiquidacion: 1,
      trabajadores: [
        {
          trabajador: trabajadorBase,
          conceptos: [
            { codigoLre: '2101', nombre: 'Sueldo', monto: 800000, tipo: 'haber' } as never,
            { codigoLre: '3141', nombre: 'AFP', monto: 80000, tipo: 'descuento' } as never,
            { codigoLre: '3143', nombre: 'Salud', monto: 56000, tipo: 'descuento' } as never,
            { codigoLre: '3161', nombre: 'Impuesto', monto: 10000, tipo: 'impuesto' } as never,
            { codigoLre: null, nombre: 'Sin código', monto: 50, tipo: 'haber' } as never,
          ],
        },
      ],
    });

    expect(borrador.lineas).toHaveLength(4);
    expect(borrador.conceptosSinCodigoLre).toBe(1);
    expect(borrador.listoParaEnvio).toBe(false);
    expect(puedeDescargarLre(borrador)).toBe(true);
    expect(generarCsvLre(borrador)).toContain('2101');
    expect(generarCsvLre(borrador)).toContain('3141');
    expect(generarCsvLre(borrador)).not.toContain('1101');
  });

  const sueldo = { codigoLre: '2101', nombre: 'Sueldo', monto: 500000, tipo: 'haber' } as never;
  const aporte = (codigoLre: string | null, nombre: string, monto: number) =>
    ({ codigoLre, nombre, monto, tipo: 'cotizacion', clasificacion: 'aporte_referencia' }) as never;

  it('incluye los aportes del empleador y marca el que no tiene código', () => {
    const { lineas, conceptosSinCodigo } = mapearTrabajadorALre({
      periodo: '2026-09',
      trabajador: trabajadorBase,
      conceptos: [
        sueldo,
        aporte('4155', 'SIS empleador', 17800),
        aporte('4151', 'AFC empleador', 24000),
        aporte('4152', 'Mutual empleador', 9300),
        aporte(null, 'Aporte sin código', 300),
      ],
    });

    expect(lineas.map((l) => l.codigoLre)).toEqual(['2101', '4155', '4151', '4152']);
    expect(conceptosSinCodigo.map((c) => c.nombreConcepto)).toEqual(['Aporte sin código']);
  });

  const conReforma = (periodo: string, reformaDesde: string | null) =>
    construirBorradorLre({
      periodo,
      reformaDesde,
      empresaNombre: 'Demo',
      idLiquidacionPeriodo: 1,
      versionLiquidacion: 1,
      trabajadores: [
        {
          trabajador: {
            idLiquidacionTrabajador: 1,
            rut: '11.111.111-1',
            nombreTrabajador: 'Ana Pérez',
            totalHaberes: 500000,
            totalDescuentos: 0,
            liquidoPagar: 500000,
          } as never,
          conceptos: [
            sueldo,
            aporte('4155', 'SIS empleador', 17800),
            aporte('4158', 'Rentabilidad protegida', 9000),
            aporte('4159', 'Expectativa de vida', 7200),
            aporte('4160', 'Cuenta individual', 1000),
          ],
        },
      ],
    });

  it.each([
    ['apagados', '2026-09', null],
    ['anteriores al mes de inicio', '2026-09', '2026-10'],
  ])('códigos de la reforma %s: ni columnas, ni líneas, ni total', (_, periodo, desde) => {
    const borrador = conReforma(periodo, desde);
    const [cabecera, fila] = generarFormatoOficialLre(borrador, desde)
      .split('\r\n')
      .map((linea) => linea.split(';'));

    expect(borrador.lineas.map((l) => l.codigoLre)).toEqual(['2101', '4155']);
    expect(borrador.conceptosSinCodigoLre).toBe(0);
    expect(cabecera).not.toContain('4158');
    expect(fila[cabecera.indexOf('5410')]).toBe('17800');
    expect(fila[cabecera.indexOf('5501')]).toBe('500000');
  });

  it('códigos de la reforma encendidos: van después del 4157 y suman en el 5410', () => {
    const borrador = conReforma('2026-10', '2026-10');
    const [cabecera, fila] = generarFormatoOficialLre(borrador, '2026-10')
      .split('\r\n')
      .map((linea) => linea.split(';'));
    const desde4157 = cabecera.indexOf('4157');

    expect(cabecera.slice(desde4157, desde4157 + 4)).toEqual(['4157', '4158', '4159', '4160']);
    expect(fila[cabecera.indexOf('4159')]).toBe('7200');
    expect(fila[cabecera.indexOf('5410')]).toBe('35000');
    expect(fila[cabecera.indexOf('5301')]).toBe('');
    expect(fila[cabecera.indexOf('5501')]).toBe('500000');
  });

  it('marca listo para envío cuando todos los conceptos exportables tienen código', () => {
    const borrador = construirBorradorLre({
      periodo: '2026-06',
      empresaNombre: 'Demo',
      idLiquidacionPeriodo: 2,
      versionLiquidacion: 1,
      trabajadores: [
        {
          trabajador: trabajadorBase,
          conceptos: [
            { codigoLre: '2101', nombre: 'Sueldo', monto: 100, tipo: 'haber' } as never,
            { codigoLre: '3141', nombre: 'AFP', monto: 10, tipo: 'descuento' } as never,
          ],
        },
      ],
    });

    expect(borrador.listoParaEnvio).toBe(true);
    expect(borrador.conceptosSinCodigoLre).toBe(0);
  });

  it('no permite descargar borrador vacío', () => {
    const borrador = construirBorradorLre({
      periodo: '2026-06',
      empresaNombre: 'Demo',
      idLiquidacionPeriodo: 3,
      versionLiquidacion: 1,
      trabajadores: [
        {
          trabajador: trabajadorBase,
          conceptos: [
            { codigoLre: null, nombre: 'Pendiente', monto: 100, tipo: 'haber' } as never,
          ],
        },
      ],
    });

    expect(borrador.lineas).toHaveLength(0);
    expect(puedeDescargarLre(borrador)).toBe(false);
  });
});
