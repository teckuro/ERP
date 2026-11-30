import { describe, expect, it } from 'vitest';

import { evaluarDiagnosticoFichaEmpleado } from './empleado-ficha-validacion.rules';
import { pendientesDesdeDiagnostico, textoPendienteFicha } from './empleado-pendientes-ficha.rules';

describe('pendientesDesdeDiagnostico (REQ-020)', () => {
  it('el bloque es el del ítem, no el que sugieren las palabras del mensaje', () => {
    const pendientes = pendientesDesdeDiagnostico(
      evaluarDiagnosticoFichaEmpleado({ relacionLaboral: 'HONORARIOS', estado: 'activo' }),
    );
    const monto = pendientes.find((p) => p.id === 'honorarios.amount');

    expect(monto?.bloque).toBe('remuneracion');
    expect(monto && textoPendienteFicha(monto)).toBe('Ingrese el monto bruto de honorarios.');
  });

  it('los datos van antes que el estado o el paso del alta, y los avisos al final', () => {
    const pendientes = pendientesDesdeDiagnostico(
      evaluarDiagnosticoFichaEmpleado({
        relacionLaboral: 'CONTRATO',
        estado: 'borrador',
        pasoAltaAvanzada: 3,
        cargas: 2,
      }),
    );
    const ids = pendientes.map((p) => p.id);

    expect(ids.indexOf('personal.identity')).toBeLessThan(ids.indexOf('alta.avanzada'));
    expect(ids.indexOf('alta.avanzada')).toBeLessThan(ids.indexOf('contract.family-allowance'));
    expect(pendientes.at(-1)?.obligatorio).toBe(false);
  });

  it('cuenta temporal: pide reemplazarla', () => {
    const pendientes = pendientesDesdeDiagnostico(
      evaluarDiagnosticoFichaEmpleado({ relacionLaboral: 'CONTRATO', numeroCuenta: 'DRAFT-1' }),
    );
    const cuenta = pendientes.find((p) => p.id === 'bank.account-number');

    expect(cuenta && textoPendienteFicha(cuenta)).toBe('Reemplace la cuenta bancaria temporal.');
  });

  it('un ítem sin texto propio usa el de la regla', () => {
    expect(
      textoPendienteFicha({ id: 'otro', bloque: 'general', mensaje: 'Texto de la regla', obligatorio: true }),
    ).toBe('Texto de la regla');
  });
});
