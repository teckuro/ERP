import { describe, expect, it } from 'vitest';

import {
  estadoQueCierraElMes,
  nominasPorRecalcular,
  type NominaDePersona,
} from './nominas-de-persona.rules';

const nomina = (datos: Partial<NominaDePersona> = {}): NominaDePersona => ({
  id: 'n1',
  estado: 'calculada',
  naturaleza: 'liquidacion_legal',
  calculoVigente: true,
  ...datos,
});

describe('estadoQueCierraElMes', () => {
  it('sin nómina, o con una abierta, se puede registrar', () => {
    expect(estadoQueCierraElMes([])).toBeNull();
    for (const estado of ['borrador', 'en_revision', 'calculada', 'aprobada', 'reabierta'] as const) {
      expect(estadoQueCierraElMes([nomina({ estado })])).toBeNull();
    }
  });

  it('cerrada o liquidada, no', () => {
    expect(estadoQueCierraElMes([nomina({ estado: 'cerrada' })])).toBe('cerrada');
    expect(estadoQueCierraElMes([nomina({ estado: 'liquidada' })])).toBe('liquidada');
  });

  it('una rectificación abierta vuelve a permitirlo', () => {
    expect(
      estadoQueCierraElMes([
        nomina({ estado: 'cerrada' }),
        nomina({ id: 'n2', estado: 'en_revision', naturaleza: 'rectificacion' }),
      ]),
    ).toBeNull();
  });

  it('un anticipo cerrado o una nómina anulada no cuentan', () => {
    expect(
      estadoQueCierraElMes([
        nomina({ estado: 'cerrada', naturaleza: 'anticipo' }),
        nomina({ estado: 'anulada' }),
      ]),
    ).toBeNull();
  });
});

describe('nominasPorRecalcular', () => {
  it('solo las abiertas con cálculo vigente, sin anticipos', () => {
    expect(
      nominasPorRecalcular([
        nomina({ id: 'vigente' }),
        nomina({ id: 'sin-calculo', calculoVigente: false }),
        nomina({ id: 'cerrada', estado: 'cerrada' }),
        nomina({ id: 'anticipo', naturaleza: 'anticipo' }),
      ]),
    ).toEqual(['vigente']);
  });
});
