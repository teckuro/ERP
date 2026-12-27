import { describe, expect, it } from 'vitest';

import type { NominaCalculoPeriodoSnapshot } from '../../models/proceso-mensual.model';
import { presentarVersionesCalculo } from './nomina-versiones-calculo.presenter';

const guardado = (idCalculoPeriodo: number, totalLiquido: number) =>
  ({
    idCalculoPeriodo,
    totalLiquido,
    totalTrabajadores: 3,
    fechaGeneracion: '2026-12-10T12:00:00Z',
  }) as NominaCalculoPeriodoSnapshot;

describe('presentarVersionesCalculo', () => {
  it('compara cada cálculo con el que reemplazó', () => {
    const vistas = presentarVersionesCalculo(
      [guardado(4, 900), guardado(3, 1000), guardado(2, 1000), guardado(1, 700)],
      4,
      true,
    );
    expect(vistas.map((v) => [v.titulo, v.cambio, v.tono])).toEqual([
      ['Versión 4, vigente', '−$100 que el anterior', 'descuenta'],
      ['Cálculo anterior', 'Mismo líquido que el anterior', 'igual'],
      ['Cálculo anterior', '+$300 que el anterior', 'suma'],
      ['Cálculo anterior', '', 'igual'],
    ]);
  });

  it('dice si el último cálculo quedó desactualizado', () => {
    expect(presentarVersionesCalculo([guardado(1, 700)], 1, false)[0].titulo).toBe(
      'Versión 1, desactualizada',
    );
    expect(presentarVersionesCalculo([], 0, false)).toEqual([]);
  });
});
