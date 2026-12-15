import { describe, expect, it } from 'vitest';

import {
  debeConfirmarCambioMetodoAusencias,
  etiquetaMetodoAusencias,
  metodoAusenciasDesdeBasePorDia,
} from './parametros-ausencias.rules';

describe('parametros-ausencias.rules', () => {
  it('traduce la columna de la configuración al método del cálculo', () => {
    expect(metodoAusenciasDesdeBasePorDia(true)).toBe('DIAS_MES');
    expect(metodoAusenciasDesdeBasePorDia(false)).toBe('BASE_30');
    expect(etiquetaMetodoAusencias('DIAS_MES')).toBe('En base a los días del mes');
    expect(etiquetaMetodoAusencias('BASE_30')).toBe('En base a 30 días');
  });

  // DT: ambos métodos son válidos si se aplican de forma constante; un cambio se confirma.
  it('pide confirmar al pasar a un método distinto al del mes anterior', () => {
    expect(debeConfirmarCambioMetodoAusencias({ nuevo: true, guardadoPeriodo: false, anterior: false })).toBe(true);
  });

  it('pide confirmar en un período nuevo que no sigue el método del mes anterior', () => {
    expect(debeConfirmarCambioMetodoAusencias({ nuevo: true, guardadoPeriodo: null, anterior: false })).toBe(true);
  });

  it('no pregunta si se mantiene el método del mes anterior', () => {
    expect(debeConfirmarCambioMetodoAusencias({ nuevo: false, guardadoPeriodo: true, anterior: false })).toBe(false);
  });

  it('no vuelve a preguntar si el período ya tenía guardado ese método', () => {
    expect(debeConfirmarCambioMetodoAusencias({ nuevo: true, guardadoPeriodo: true, anterior: false })).toBe(false);
  });

  it('sin mes anterior ni ficha con qué comparar, no pregunta', () => {
    expect(debeConfirmarCambioMetodoAusencias({ nuevo: true, guardadoPeriodo: null, anterior: null })).toBe(false);
  });
});
