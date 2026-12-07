import { describe, expect, it } from 'vitest';

import {
  TITULO_RECALCULO_SIN_CAMBIOS,
  presentarDiffRecalculo,
  resumenUltimoRecalculo,
} from './nomina-calculo-version-diff.presenter';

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

  const conCambios = {
    versionAnterior: 2,
    versionActual: 3,
    hayCambios: true,
    campos: [{ campo: 'totalTrabajadores' as const, anterior: 2, actual: 3, delta: 1 }],
  };

  it('el último recálculo con cambios muestra qué cambió respecto del anterior', () => {
    const ultimo = resumenUltimoRecalculo([
      { versionAnterior: 1, versionActual: 2, hayCambios: false, campos: [] },
      conCambios,
    ]);
    expect(ultimo?.titulo).toBe('Cambios respecto del cálculo anterior');
    expect(ultimo?.campos[0]).toMatchObject({ label: 'Trabajadores', anterior: '2', actual: '3', delta: '+1' });
  });

  it('si el último recálculo no cambió nada lo dice, sin mostrar un cambio más antiguo', () => {
    const ultimo = resumenUltimoRecalculo([
      conCambios,
      { versionAnterior: 3, versionActual: 4, hayCambios: false, campos: [] },
      { versionAnterior: 4, versionActual: 5, hayCambios: false, campos: [] },
    ]);
    expect(ultimo).toEqual({ id: '4-5', titulo: TITULO_RECALCULO_SIN_CAMBIOS, campos: [] });
  });

  it('sin recálculos no muestra nada', () => {
    expect(resumenUltimoRecalculo([])).toBeNull();
  });
});
