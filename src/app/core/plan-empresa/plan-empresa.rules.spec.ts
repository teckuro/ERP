import { describe, expect, it } from 'vitest';

import {
  normalizarPlan,
  planIncluye,
  PLANES_EMPRESA,
  type FuncionPlan,
} from './plan-empresa.rules';

describe('plan de la empresa', () => {
  const incluye = (funcion: FuncionPlan) =>
    [null, ...PLANES_EMPRESA].map((plan) => planIncluye(plan, funcion));

  // Mismo reparto que plan_empresa_incluye() en la base.
  it.each(['pagos', 'reportes', 'documentos', 'plantillas'] as const)('%s: Completo', (funcion) => {
    expect(incluye(funcion)).toEqual([true, false, true, true]);
  });
  it.each(['asistente', 'perfiles', 'historial', 'licencias_correo'] as const)(
    '%s: Avanzado',
    (funcion) => {
      expect(incluye(funcion)).toEqual([true, false, false, true]);
    },
  );

  it('un valor desconocido cuenta como sin plan', () => {
    expect(normalizarPlan('avanzado')).toBe('avanzado');
    for (const malo of ['oro', '', null, undefined, [{}]]) expect(normalizarPlan(malo)).toBeNull();
  });
});
