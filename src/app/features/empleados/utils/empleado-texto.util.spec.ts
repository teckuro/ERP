import { describe, expect, it } from 'vitest';

import type { EmpleadoMonedaCatalogOption } from '../models/empleado-catalogos.model';
import {
  etiquetaCatalogo,
  montoConMoneda,
  plural,
  tiposContratoConRespaldo,
  unirTextos,
} from './empleado-texto.util';

const monedas = [
  { value: 1, label: 'Peso', codigo: 'CLP' },
  { value: 2, label: 'Unidad de fomento', codigo: 'UF' },
] as EmpleadoMonedaCatalogOption[];

describe('empleado-texto.util', () => {
  it('etiquetaCatalogo devuelve vacío sin valor o sin opción', () => {
    const opciones = [{ value: 1, label: 'Uno' }];
    expect([1, 2, null, undefined].map((v) => etiquetaCatalogo(opciones, v))).toEqual([
      'Uno',
      '',
      '',
      '',
    ]);
  });

  it('montoConMoneda: pesos, UF, sin moneda y sin monto', () => {
    expect(montoConMoneda(900000, 1, monedas)).toBe('$900.000');
    expect(montoConMoneda(4.2, 2, monedas)).toBe('4,2 UF');
    expect(montoConMoneda(900000, null, monedas)).toBe('$900.000');
    expect(montoConMoneda(0, 1, monedas)).toBe('');
    expect(montoConMoneda(null, 1, monedas)).toBe('');
  });

  it('plural y unirTextos', () => {
    expect([plural(1, 'carga', 'cargas'), plural(2, 'carga', 'cargas')]).toEqual([
      '1 carga',
      '2 cargas',
    ]);
    expect(unirTextos(['a', '', null, false, ' b '])).toBe('a, b');
  });

  it('tiposContratoConRespaldo usa el catálogo y, si viene vacío, los tipos de la ley', () => {
    const catalogo = [{ value: 'INDEFINIDO' as const, label: 'Indefinido (base)' }];
    expect(tiposContratoConRespaldo(catalogo)).toBe(catalogo);
    expect(tiposContratoConRespaldo([]).map(({ value }) => value)).toEqual([
      'INDEFINIDO',
      'PLAZO_FIJO',
      'OBRA_SERVICIO',
      'CASA_PARTICULAR',
    ]);
  });
});
