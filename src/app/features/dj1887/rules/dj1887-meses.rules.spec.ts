import { describe, expect, it } from 'vitest';

import { crearNominaResumen } from '../../nomina-mensual/models/nomina-periodo.models';
import { mesesPendientes } from './dj1887-meses.rules';

describe('mesesPendientes', () => {
  it('separa meses sin nómina, sin liquidar y con pagos extraordinarios', () => {
    const nominas = [
      crearNominaResumen({ periodo: '2026-01', estado: 'cerrada' }),
      crearNominaResumen({ periodo: '2026-02', estado: 'reabierta' }),
      crearNominaResumen({ periodo: '2026-03', estado: 'anulada' }),
      crearNominaResumen({
        periodo: '2026-01',
        estado: 'cerrada',
        naturaleza: 'pago_extraordinario',
      }),
      crearNominaResumen({ periodo: '2026-04', estado: 'liquidada', naturaleza: 'anticipo' }),
      crearNominaResumen({ periodo: '2025-12', estado: 'calculada' }),
    ];
    expect(mesesPendientes(nominas, 2026, '2026-04-10')).toEqual({
      sinNomina: ['2026-03', '2026-04'],
      sinLiquidar: ['2026-02'],
      extraordinarios: ['2026-01'],
    });
  });

  it('una rectificación sin terminar deja el mes pendiente', () => {
    const nominas = [
      crearNominaResumen({ periodo: '2026-01', estado: 'cerrada' }),
      crearNominaResumen({ periodo: '2026-01', estado: 'calculada', naturaleza: 'rectificacion' }),
    ];
    expect(mesesPendientes(nominas, 2026, '2026-01-31').sinLiquidar).toEqual(['2026-01']);
  });

  it('al declarar en marzo cuenta el año completo', () => {
    expect(mesesPendientes([], 2026, '2027-03-01').sinNomina).toHaveLength(12);
  });
});
