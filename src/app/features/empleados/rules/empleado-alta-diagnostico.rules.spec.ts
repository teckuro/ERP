import { describe, expect, it } from 'vitest';
import { mapDiagnosticoItemsToEvaluatedRules } from './empleado-alta-diagnostico.rules';
import { evaluarDiagnosticoFichaEmpleado } from './empleado-diagnostico.rules';

describe('empleado-alta-diagnostico.rules', () => {
  it('mapea items del kernel a reglas evaluadas del wizard', () => {
    const diagnostico = evaluarDiagnosticoFichaEmpleado({
      origenCreacion: 'avanzado',
      pasoAltaAvanzada: 0,
      rut: '',
      nombres: '',
      apellidoPaterno: '',
    } as never);
    const rules = mapDiagnosticoItemsToEvaluatedRules(diagnostico);
    expect(Array.isArray(rules)).toBe(true);
  });
});
