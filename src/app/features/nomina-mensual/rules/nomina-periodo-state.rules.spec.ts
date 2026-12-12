import { describe, expect, it } from 'vitest';

import {
  estadoNominaBloqueaEdicion,
  exigirTransicionNomina,
  nominaRequiereAccion,
  puedeTransicionarNomina,
  proximoPasoNomina,
  pasoNominaEnCurso,
  textoPasoNomina,
} from './nomina-periodo-state.rules';

describe('nomina-periodo-state.rules', () => {
  it('acepta el ciclo operativo completo', () => {
    const ciclo = [
      ['borrador', 'dotacion_generada'],
      ['dotacion_generada', 'en_revision'],
      ['en_revision', 'calculada'],
      ['calculada', 'validada'],
      ['validada', 'aprobada'],
      ['aprobada', 'liquidada'],
      ['liquidada', 'cerrada'],
      ['cerrada', 'reabierta'],
    ] as const;
    for (const [origen, destino] of ciclo) {
      expect(puedeTransicionarNomina(origen, destino)).toBe(true);
    }
  });

  it('rechaza saltos que omiten evidencia', () => {
    expect(() => exigirTransicionNomina('borrador', 'cerrada')).toThrow(/no permitida/i);
    expect(puedeTransicionarNomina('anulada', 'borrador')).toBe(false);
  });

  it('bloquea edición en liquidada, cerrada y anulada', () => {
    expect(estadoNominaBloqueaEdicion('liquidada')).toBe(true);
    expect(estadoNominaBloqueaEdicion('cerrada')).toBe(true);
    expect(estadoNominaBloqueaEdicion('anulada')).toBe(true);
    expect(estadoNominaBloqueaEdicion('en_revision')).toBe(false);
  });

  it('expone siguiente paso y requerimiento de acción', () => {
    expect(proximoPasoNomina('calculada')).toBe('cierre');
    expect(proximoPasoNomina('liquidada')).toBe('cierre');
    expect(proximoPasoNomina('cerrada')).toBe('sin_accion');
    expect(nominaRequiereAccion('reabierta')).toBe(true);
    expect(nominaRequiereAccion('cerrada')).toBe(false);
  });

  describe('pasoNominaEnCurso (G5: una sola escala de 5 pasos)', () => {
    it.each([
      ['borrador', 1, 'Parámetros'],
      ['dotacion_generada', 2, 'Dotación'],
      ['en_revision', 3, 'Movimientos'],
      ['reabierta', 3, 'Movimientos'],
      ['calculada', 5, 'Cierre'],
      ['validada', 5, 'Cierre'],
      ['aprobada', 5, 'Cierre'],
      ['liquidada', 5, 'Cierre'],
    ] as const)('%s → paso %i (%s) de 5', (estado, numero, etiqueta) => {
      const paso = pasoNominaEnCurso(estado);
      expect(paso).toMatchObject({ numero, total: 5, etiqueta });
    });

    it('cerrada y anulada no tienen paso en curso', () => {
      expect(pasoNominaEnCurso('cerrada')).toBeNull();
      expect(pasoNominaEnCurso('anulada')).toBeNull();
    });

    it('arma el texto con la misma escala del Generador', () => {
      const paso = pasoNominaEnCurso('borrador');
    expect(paso && textoPasoNomina(paso)).toBe('Paso 1 de 5 · Parámetros');
    });
  });
});
