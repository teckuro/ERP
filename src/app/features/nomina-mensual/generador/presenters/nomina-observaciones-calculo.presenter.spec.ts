import { describe, expect, it } from 'vitest';

import type { MotorCalculoIssue, MotorCalculoSeveridad } from '../../models/proceso-mensual.model';
import {
  hayAlgoQueRevisar,
  ubicarObservacionesCalculo,
} from './nomina-observaciones-calculo.presenter';
import type { BloqueDesglose, LineaBloqueDesglose } from './paso-calculo-fila.presenter';

const linea = (id: string): LineaBloqueDesglose => ({
  id,
  concepto: id,
  nota: '',
  monto: '$1',
  esTotal: false,
});
const issue = (codigo: string, severidad: MotorCalculoSeveridad, mensaje = 'x') =>
  ({ codigo, severidad, mensaje }) as MotorCalculoIssue;

describe('ubicarObservacionesCalculo', () => {
  const gratificacion = linea('GRATIFICACION_ART_50');
  const impuesto = linea('IMPUESTO_UNICO');
  const bloques: BloqueDesglose[] = [
    { titulo: 'Haberes', lineas: [gratificacion] },
    { titulo: 'Descuentos', lineas: [impuesto, linea('ANTICIPO'), linea('ANTICIPO')] },
  ];

  it('pone cada explicación junto a su línea, sin nombres técnicos', () => {
    const { porLinea, generales } = ubicarObservacionesCalculo(
      [issue('GRATIFICACION_TOPE_APLICADO', 'INFO'), issue('IMPUESTO_CALCULADO', 'INFO')],
      bloques,
    );
    expect(porLinea.get(gratificacion)).toEqual({
      tono: 'info',
      textos: [expect.stringContaining('tope mensual')],
    });
    expect(porLinea.get(impuesto)?.textos).toEqual([
      'Se calculó con la tabla de impuesto único de este mes.',
    ]);
    expect(generales).toBeNull();
  });

  it('en una línea con algo que revisar, manda ese tono', () => {
    const { porLinea } = ubicarObservacionesCalculo(
      [
        issue('IMPUESTO_CALCULADO', 'INFO'),
        issue('ZONA_EXTREMA_NO_REBAJADA', 'ADVERTENCIA', 'Sin la rebaja.'),
      ],
      bloques,
    );
    expect(porLinea.get(impuesto)).toMatchObject({ tono: 'aviso' });
    expect(porLinea.get(impuesto)?.textos).toHaveLength(2);
  });

  it('sin línea propia, o si su línea no está, va en las generales y sin repetir', () => {
    const { porLinea, generales } = ubicarObservacionesCalculo(
      [
        issue('ENTRADA_SIN_MONTO', 'ADVERTENCIA', 'a'),
        issue('ENTRADA_SIN_MONTO', 'ADVERTENCIA', 'b'),
        issue('APV_SIN_TOPE', 'ADVERTENCIA', 'Falta el tope de APV.'),
        issue('OTRO', 'INFO', 'Revise el contrato.'),
      ],
      bloques,
    );
    expect(porLinea.size).toBe(0);
    expect(generales).toEqual({
      tono: 'aviso',
      textos: [
        'Un movimiento del mes no tiene monto y no se calculó.',
        'Falta el tope de APV.',
        'Revise el contrato.',
      ],
    });
  });

  it('con dos líneas del mismo código explica solo la primera', () => {
    const { porLinea } = ubicarObservacionesCalculo(
      [issue('ANTICIPO_DESCONTADO', 'INFO')],
      bloques,
    );
    expect([...porLinea.keys()]).toEqual([bloques[1].lineas[1]]);
  });

  it('lo que impide pagar queda a la vista, no detrás de un ícono', () => {
    const resultado = ubicarObservacionesCalculo(
      [issue('IMPUESTO_TABLA_NO_DISPONIBLE', 'BLOQUEO')],
      bloques,
    );
    expect(resultado.bloqueos).toEqual([
      'Falta la tabla del impuesto único del mes. No se descontó impuesto.',
    ]);
    expect(resultado.porLinea.size).toBe(0);
    expect(resultado.generales).toBeNull();
  });

  it('sin observaciones no muestra nada', () => {
    expect(ubicarObservacionesCalculo([], bloques)).toEqual({
      bloqueos: [],
      porLinea: new Map(),
      generales: null,
    });
  });

  it('solo pide completar la ficha si hay algo que revisar', () => {
    expect(hayAlgoQueRevisar([issue('IMPUESTO_CALCULADO', 'INFO')])).toBe(false);
    expect(hayAlgoQueRevisar([issue('APV_SIN_TOPE', 'ADVERTENCIA')])).toBe(true);
    expect(hayAlgoQueRevisar([])).toBe(false);
  });
});
