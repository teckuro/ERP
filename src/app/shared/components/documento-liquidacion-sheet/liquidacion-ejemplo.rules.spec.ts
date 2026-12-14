import type { VistaPreviaDocumentoLiquidacion } from '../../../features/administracion/rules/administracion.rules';
import { buildLiquidacionDocumentoSheetEjemplo } from './liquidacion-documento-sheet.mapper';
import {
  PARAMETROS_EJEMPLO_RESPALDO,
  calcularLiquidacionEjemplo,
  ultimoDiaPeriodo,
} from './liquidacion-ejemplo.rules';

const P = PARAMETROS_EJEMPLO_RESPALDO;

describe('liquidacion-ejemplo.rules', () => {
  it('calcula el ejemplo con los indicadores del período', () => {
    expect(calcularLiquidacionEjemplo(P)).toEqual({
      sueldoBase: 1_200_000,
      gratificacion: 219_115,
      imponible: 1_419_115,
      afp: 148_439,
      salud: 99_338,
      cesantia: 8_515,
      baseTributable: 1_162_823,
      impuesto: 7_395,
      totalDescuentos: 263_687,
      liquido: 1_155_428,
    });
  });

  it('usa el 25 % cuando no alcanza el tope de la gratificación (art. 50)', () => {
    expect(calcularLiquidacionEjemplo(P, 600_000).gratificacion).toBe(150_000);
  });

  it('aplica los topes imponibles de AFP, salud y cesantía', () => {
    const alto = calcularLiquidacionEjemplo(P, 9_000_000);
    expect(alto.afp).toBe(Math.round(90 * P.uf * 0.1046));
    expect(alto.salud).toBe(Math.round(90 * P.uf * 0.07));
    expect(alto.cesantia).toBe(Math.round(135.2 * P.uf * 0.006));
  });

  it('no cobra impuesto dentro del tramo exento', () => {
    expect(calcularLiquidacionEjemplo(P, 600_000).impuesto).toBe(0);
  });

  it('ultimoDiaPeriodo respeta febrero y los años bisiestos', () => {
    expect(ultimoDiaPeriodo('2026-11')).toBe('2026-11-30');
    expect(ultimoDiaPeriodo('2027-02')).toBe('2027-02-28');
    expect(ultimoDiaPeriodo('2028-02')).toBe('2028-02-29');
  });

  it('el documento muestra el período y la UF recibidos, con un trabajador ficticio', () => {
    const vista = { razonSocial: 'Empresa Demo' } as VistaPreviaDocumentoLiquidacion;
    const doc = buildLiquidacionDocumentoSheetEjemplo(vista, {
      ...P,
      periodo: '2027-02',
      uf: 42_000,
    });

    expect(doc.periodoLabel).toBe('febrero 2027');
    expect(doc.periodoCorto).toBe('FEB-27');
    expect(doc.fechaPago).toBe('2027-02-28');
    expect(doc.detalle?.uf).toBe(42_000);
    expect(doc.trabajador.nombre).toBe('Trabajador de ejemplo');
    expect(doc.totalHaberes - doc.totalDescuentos).toBe(doc.liquidoAPago);
  });
});
