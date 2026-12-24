import { describe, expect, it } from 'vitest';

import { crearNominaResumen } from '../../nomina-mensual/models/nomina-periodo.models';
import { crearFiltrosSeleccionNominaLiquidacion } from './liquidaciones-oficiales.presenter';

describe('liquidaciones-oficiales.presenter', () => {
  it('crearFiltrosSeleccionNominaLiquidacion incluye búsqueda y filtros derivados', () => {
    const filtros = crearFiltrosSeleccionNominaLiquidacion([
      crearNominaResumen({
        id: 'a',
        estado: 'liquidada',
        periodo: '2026-04',
        empresaNombre: 'Acme',
        evidenciaCalculo: { idCalculoPeriodo: 1, versionCalculo: 1, calculoVigente: true },
      }),
      crearNominaResumen({
        id: 'b',
        estado: 'cerrada',
        periodo: '2026-03',
        empresaNombre: 'Beta',
        evidenciaCalculo: { idCalculoPeriodo: 2, versionCalculo: 1, calculoVigente: true },
      }),
    ]);

    expect(filtros.some((f) => f.id === 'busqueda')).toBe(true);
    expect(filtros.some((f) => f.id === 'periodo')).toBe(true);
    expect(filtros.some((f) => f.id === 'estado')).toBe(true);

    const busqueda = filtros.find((f) => f.id === 'busqueda');
    expect(busqueda?.predicate?.(
      crearNominaResumen({ empresaNombre: 'Acme', estado: 'liquidada', periodo: '2026-04' }),
      'acme',
    )).toBe(true);
    expect(busqueda?.predicate?.(
      crearNominaResumen({ empresaNombre: 'Beta', estado: 'cerrada', periodo: '2026-03' }),
      'acme',
    )).toBe(false);
  });
});
