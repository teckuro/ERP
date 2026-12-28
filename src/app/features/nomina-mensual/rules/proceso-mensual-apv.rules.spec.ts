import { describe, expect, it } from 'vitest';

import type { ParametroGeneral } from '../../parametros-generales/models/parametro-general.model';
import { esLineaApv, rebajaTributariaApv, resolverApv } from './proceso-mensual-apv.rules';

const parametros = (over: Partial<ParametroGeneral> = {}) =>
  ({ uf: 40_000, topeApvMensual: null, topeApvMensualUf: 50, ...over }) as ParametroGeneral;
const apv = { idInstitucion: 2, valor: 2, moneda: 'UF', regimen: 'B' } as const;

describe('proceso-mensual-apv.rules', () => {
  it('convierte la UF y nombra el régimen con su línea del Libro', () => {
    expect(resolverApv(apv, [], parametros())).toEqual({
      estado: 'aplica',
      monto: 80_000,
      uf: 40_000,
      descripcion: 'APV régimen B',
      codigoLre: '3156',
    });
  });

  it('distingue no tener APV de no poder calcularlo', () => {
    expect(resolverApv(null, [], parametros()).estado).toBe('no_aplica');
    expect(resolverApv({ ...apv, valor: 0 }, [], parametros()).estado).toBe('no_aplica');
    expect(resolverApv({ ...apv, moneda: null }, [], parametros()).estado).toBe('falta_moneda');
    expect(resolverApv(apv, [], parametros({ uf: null })).estado).toBe('falta_uf');
    expect(resolverApv(apv, [], null).estado).toBe('falta_uf');
  });

  it('rebaja solo en régimen B y hasta el tope, en pesos o convertido desde UF', () => {
    expect(rebajaTributariaApv(80_000, 'B', parametros())).toBe(80_000);
    expect(rebajaTributariaApv(3_000_000, 'B', parametros())).toBe(2_000_000);
    expect(rebajaTributariaApv(80_000, 'B', parametros({ topeApvMensual: 60_000 }))).toBe(60_000);
    expect(rebajaTributariaApv(80_000, 'A', parametros())).toBe(0);
    expect(rebajaTributariaApv(80_000, null, parametros())).toBe(0);
  });

  it('sin tope del período no inventa la rebaja', () => {
    expect(rebajaTributariaApv(80_000, 'B', parametros({ topeApvMensualUf: null }))).toBeNull();
  });

  it('reconoce un APV cargado como descuento por su línea del Libro o su nombre', () => {
    expect(esLineaApv({ codigo: 'X', descripcion: 'Ahorro', codigoLre: '3155' })).toBe(true);
    expect(esLineaApv({ codigo: 'APV', descripcion: 'Cuprum' })).toBe(true);
    expect(esLineaApv({ codigo: 'X', descripcion: 'Ahorro previsional voluntario' })).toBe(true);
    expect(esLineaApv({ codigo: 'PREST', descripcion: 'Préstamo', codigoLre: '3185' })).toBe(false);
  });
});
