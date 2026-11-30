import { describe, expect, it } from 'vitest';

import {
  CODIGO_TRAZA_PARAMETROS_BASE,
  VERSION_MOTOR_PARAMETROS_BASE,
  esSnapshotParametrosBase,
} from './nomina-parametros-base-snapshot.rules';

describe('esSnapshotParametrosBase', () => {
  it('identifica snapshot parametrosBase por versionMotor', () => {
    expect(esSnapshotParametrosBase({ versionMotor: VERSION_MOTOR_PARAMETROS_BASE } as never)).toBe(true);
    expect(esSnapshotParametrosBase({ versionMotor: 'MOTOR-03B' } as never)).toBe(false);
  });

  it('también por su código de trazabilidad', () => {
    expect(
      esSnapshotParametrosBase({
        versionMotor: 'MOTOR-03B',
        trazabilidad: [{ codigo: CODIGO_TRAZA_PARAMETROS_BASE }],
      } as never),
    ).toBe(true);
  });
});
