import { describe, expect, it } from 'vitest';

import type { EntradaMensualMotor } from '../models/proceso-mensual.model';
import {
  ausenciasJustificadas,
  calcularSemanaCorrida,
} from './proceso-mensual-semana-corrida.rules';

const LUNES_A_VIERNES = [1, 2, 3, 4, 5];
const LUNES_A_SABADO = [1, 2, 3, 4, 5, 6];

describe('semana corrida (art. 45 del Código del Trabajo)', () => {
  it('junio de 2026, lunes a viernes: 21 días de trabajo, 4 domingos y 1 festivo', () => {
    // Festivos: domingo 21 (Pueblos Indígenas, no se cuenta dos veces) y lunes 29.
    const r = calcularSemanaCorrida({
      periodo: '2026-06',
      base: 420_000,
      diasLaborables: LUNES_A_VIERNES,
    });
    expect(r).toEqual({ estado: 'calculada', monto: 100_000, diasTrabajo: 21, descansos: 5 });
  });

  it('lunes a sábado: el sábado divide', () => {
    expect(
      calcularSemanaCorrida({ periodo: '2026-08', base: 500_000, diasLaborables: LUNES_A_SABADO }),
      // Agosto: 5 domingos y el sábado 15 festivo.
    ).toEqual({ estado: 'calculada', monto: 120_000, diasTrabajo: 25, descansos: 6 });
  });

  it('solo cuenta los días con contrato', () => {
    expect(
      calcularSemanaCorrida({
        periodo: '2026-06',
        base: 100_000,
        diasLaborables: LUNES_A_VIERNES,
        fechaIngreso: '2026-06-15',
        fechaRetiro: '2026-06-26',
      }),
    ).toEqual({ estado: 'calculada', monto: 10_000, diasTrabajo: 10, descansos: 1 });
  });

  it('la licencia no divide ni paga sus domingos: los cubre el subsidio', () => {
    expect(
      calcularSemanaCorrida({
        periodo: '2026-06',
        base: 160_000,
        diasLaborables: LUNES_A_VIERNES,
        ausencias: [{ desde: '2026-06-01', dias: 7 }],
      }),
    ).toEqual({ estado: 'calculada', monto: 40_000, diasTrabajo: 16, descansos: 4 });
  });

  it.each([
    ['menos de cinco días', { diasLaborables: [1, 2, 3, 4] }, 'menos_de_cinco_dias'],
    ['trabaja domingos', { diasLaborables: [3, 4, 5, 6, 7] }, 'trabaja_domingo'],
    ['ausencia sin fecha', { ausencias: [{ desde: null, dias: 2 }] }, 'ausencia_sin_fecha'],
    [
      'mes completo con licencia',
      { ausencias: [{ desde: '2026-06-01', dias: 30 }] },
      'sin_dias_de_trabajo',
    ],
  ])('%s: no calcula', (_caso, cambios, estado) => {
    expect(
      calcularSemanaCorrida({
        periodo: '2026-06',
        base: 100_000,
        diasLaborables: LUNES_A_VIERNES,
        ...cambios,
      }),
    ).toEqual({ estado });
  });

  it('la falta injustificada sigue dividiendo; permisos y licencias no', () => {
    const entrada = (
      codigoMotivoAusencia: string | null,
      over: Partial<EntradaMensualMotor> = {},
    ) =>
      ({
        cantidad: 2,
        unidad: 'dias',
        metadata: { codigoMotivoAusencia, fechaEvento: '2026-06-03' },
        ...over,
      }) as EntradaMensualMotor;
    expect(
      ausenciasJustificadas([
        entrada('AUSENCIA_INJUSTIFICADA'),
        entrada(null),
        entrada('PERMISO_LEGAL', { unidad: 'horas' }),
        entrada('PERMISO_SIN_GOCE'),
        entrada('LICENCIA_MEDICA', { metadata: { codigoMotivoAusencia: 'LICENCIA_MEDICA' } }),
      ]),
    ).toEqual([
      { desde: '2026-06-03', dias: 2 },
      { desde: null, dias: 2 },
    ]);
  });
});
