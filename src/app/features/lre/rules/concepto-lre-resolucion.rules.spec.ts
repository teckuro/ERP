import { crearConcepto } from '../../liquidaciones-oficiales/testing/liquidaciones.fixtures';
import { conCodigoLreVigente, resolverCodigoLreLinea } from './concepto-lre-resolucion.rules';

describe('concepto-lre-resolucion.rules', () => {
  it('prioriza codigoLre del catálogo BD', () => {
    expect(
      resolverCodigoLreLinea({ codigoLre: '2111', codigo: 'BONO', codigoMotor: 'BONO' }),
    ).toBe('2111');
  });

  it('usa codigo_motor antes que codigo interno', () => {
    expect(
      resolverCodigoLreLinea({ codigo: 'IMPUESTO_RENTA', codigoMotor: 'IMPUESTO_UNICO' }),
    ).toBe('3161');
  });

  it('resuelve por codigo cuando no hay catálogo ni motor', () => {
    expect(resolverCodigoLreLinea({ codigo: 'SUELDO_BASE' })).toBe('2101');
  });

  it('devuelve null para conceptos sin mapeo', () => {
    expect(resolverCodigoLreLinea({ codigo: 'ZONA_EXTREMA' })).toBeNull();
  });

  it('usa el código que hoy tiene el catálogo solo si la liquidación no lo guardó', () => {
    const conceptos = conCodigoLreVigente(
      [
        crearConcepto({ idConcepto: 1, codigoLre: '2101' }),
        crearConcepto({ idConcepto: 2, codigoLre: null }),
        crearConcepto({ idConcepto: null, codigoLre: null }),
      ],
      new Map([
        [1, '2113'],
        [2, '2104'],
      ]),
    );
    expect(conceptos.map((c) => c.codigoLre)).toEqual(['2101', '2104', null]);
  });

  it('resuelve por nombre los aportes antiguos sin código ni concepto', () => {
    const aporte = (nombre: string, tipo: 'cotizacion' | 'descuento' = 'cotizacion') =>
      crearConcepto({
        nombre,
        tipo,
        clasificacion: null,
        idConcepto: null,
        codigoLre: null,
      });
    const conceptos = conCodigoLreVigente(
      [
        aporte('SIS empleador'),
        aporte('SANNA empleador'),
        aporte('Mutual empleador'),
        aporte('AFC empleador'),
        aporte('SIS empleador', 'descuento'),
      ],
      new Map(),
    );
    expect(conceptos.map((c) => c.codigoLre)).toEqual(['4155', '4152', '4152', null, null]);
  });
});
