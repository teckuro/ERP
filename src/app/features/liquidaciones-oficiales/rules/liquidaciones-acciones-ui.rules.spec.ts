import { describe, expect, it } from 'vitest';

import { estadoInicialLiquidacionUi } from './liquidaciones-acciones-ui.rules';

describe('liquidaciones-acciones-ui.rules', () => {
  it('deriva toda liquidación generada como pendiente de autorizar', () => {
    expect(estadoInicialLiquidacionUi({ estado: 'generada' })).toBe('pendiente_autorizar');
  });

  it('respeta estadoRevision persistido en metadata o en el trabajador', () => {
    expect(
      estadoInicialLiquidacionUi({
        estado: 'generada',
        estadoRevision: 'pago_registrado',
        metadata: {},
      }),
    ).toBe('pago_registrado');
    expect(
      estadoInicialLiquidacionUi({
        estado: 'generada',
        metadata: { estadoRevision: 'autorizada' },
      }),
    ).toBe('autorizada');
  });
});
