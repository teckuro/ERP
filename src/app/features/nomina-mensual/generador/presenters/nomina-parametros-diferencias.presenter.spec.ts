import { describe, expect, it } from 'vitest';

import type { DiferenciaParametroBase } from '../models/nomina-parametros-base.models';
import {
  describirDiferencias,
  motivoRecalcularPorParametros,
} from './nomina-parametros-diferencias.presenter';

function diferencia(parcial: Partial<DiferenciaParametroBase>): DiferenciaParametroBase {
  return {
    grupo: 'parametros_generales',
    clave: 'otra',
    etiqueta: 'Otra',
    valorBase: null,
    valorActual: null,
    severidad: 'informativa',
    ...parcial,
  };
}

describe('describirDiferencias', () => {
  it('usa el nombre conocido y números con formato chileno', () => {
    const fila = diferencia({
      clave: 'sueldoMinimo18a65',
      etiqueta: 'Sueldo Minimo18a65',
      valorBase: '402082',
      valorActual: '539000',
    });
    expect(describirDiferencias([fila])).toEqual([
      'Sueldo mínimo, 18 a 65 años: antes 402.082, ahora 539.000',
    ]);
  });

  it('dice cuando no había valor y conserva los textos', () => {
    expect(describirDiferencias([diferencia({ valorActual: 'Caja Los Andes' })])).toEqual([
      'Otra: antes sin valor, ahora Caja Los Andes',
    ]);
  });

  it('dice sí o no cuando el parámetro es una opción', () => {
    const fila = diferencia({ clave: 'gratificacion', valorBase: 'true', valorActual: 'false' });
    expect(describirDiferencias([fila])).toEqual(['Gratificación legal: antes sí, ahora no']);
  });

  it('nombra el parámetro si cambió uno solo y los cuenta si son varios', () => {
    const gratificacion = diferencia({ clave: 'gratificacion' });
    expect(motivoRecalcularPorParametros([gratificacion])).toBe(
      'Cambió un parámetro: Gratificación legal. El cálculo se hizo con los valores anteriores.',
    );
    expect(motivoRecalcularPorParametros([gratificacion, diferencia({})])).toContain(
      'Cambiaron 2 parámetros.',
    );
  });

  it('avisa cuántas no caben y no agrega nada si no hay cambios', () => {
    const lineas = describirDiferencias(Array.from({ length: 14 }, () => diferencia({})));
    expect(lineas).toHaveLength(13);
    expect(lineas[12]).toBe('Y 2 más');
    expect(describirDiferencias([])).toEqual([]);
  });
});
