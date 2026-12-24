import { describe, expect, it } from 'vitest';

import {
  compararResumenesCalculoVersion,
  esSnapshotCalculoNomina,
  type ResumenCalculoVersionComparable,
} from './nomina-calculo-version-diff.rules';
import { compararConGoldenFixture, MOTOR_GOLDEN_FIXTURE_V1 } from './nomina-motor-golden.rules';

describe('nomina-calculo-version-diff.rules', () => {
  it('detecta cambios entre dos versiones consecutivas', () => {
    const v1: ResumenCalculoVersionComparable = {
      idCalculoPeriodo: 10,
      versionCalculo: 1,
      totalTrabajadores: 2,
      totalHaberes: 100,
      totalDescuentos: 10,
      totalLiquido: 90,
    };
    const v2: ResumenCalculoVersionComparable = {
      ...v1,
      idCalculoPeriodo: 11,
      versionCalculo: 2,
      totalLiquido: 95,
    };
    const diff = compararResumenesCalculoVersion(v1, v2);
    expect(diff.hayCambios).toBe(true);
    expect(diff.campos).toHaveLength(1);
    expect(diff.campos[0]?.campo).toBe('totalLiquido');
    expect(diff.campos[0]?.delta).toBe(5);
  });

  it('distingue los cálculos de los parámetros guardados', () => {
    expect(esSnapshotCalculoNomina('MOTOR-01')).toBe(true);
    expect(esSnapshotCalculoNomina('PARAMETROS-BASE-01')).toBe(false);
  });
});

describe('nomina-motor-golden.rules', () => {
  it('golden fixture sin drift cuando coincide', () => {
    expect(compararConGoldenFixture(MOTOR_GOLDEN_FIXTURE_V1).drift).toBe(false);
  });

  it('detecta drift respecto del golden', () => {
    const drift = compararConGoldenFixture({
      ...MOTOR_GOLDEN_FIXTURE_V1,
      totalLiquido: 1_900_000,
    });
    expect(drift.drift).toBe(true);
    expect(drift.camposDistintos).toContain('totalLiquido');
  });
});
