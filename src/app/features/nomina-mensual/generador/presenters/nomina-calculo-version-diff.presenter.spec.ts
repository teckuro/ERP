import { describe, expect, it } from 'vitest';

import { presentarDiffRecalculo } from './nomina-calculo-version-diff.presenter';

describe('nomina-calculo-version-diff.presenter', () => {
  it('presenta etiquetas RRHH y formatea montos', () => {
    const view = presentarDiffRecalculo({
      versionAnterior: 1,
      versionActual: 2,
      hayCambios: true,
      campos: [
        {
          campo: 'totalLiquido',
          anterior: 1_000_000,
          actual: 1_050_000,
          delta: 50_000,
        },
      ],
    });
    expect(view?.titulo).toBe('Cambios respecto del cálculo anterior');
    expect(view?.campos[0]?.label).toBe('Líquido');
    expect(view?.campos[0]?.delta).toContain('50.000');
  });

  it('devuelve null si no hay cambios', () => {
    expect(
      presentarDiffRecalculo({
        versionAnterior: 1,
        versionActual: 2,
        hayCambios: false,
        campos: [],
      }),
    ).toBeNull();
  });
});
