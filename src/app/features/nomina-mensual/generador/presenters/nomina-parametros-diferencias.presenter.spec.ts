import { describe, expect, it } from 'vitest';

import type { DiferenciaParametroBase } from '../models/nomina-parametros-base.models';
import { describirDiferencias } from './nomina-parametros-diferencias.presenter';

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

  it('avisa cuántas no caben y no agrega nada si no hay cambios', () => {
    const lineas = describirDiferencias(Array.from({ length: 14 }, () => diferencia({})));
    expect(lineas).toHaveLength(13);
    expect(lineas[12]).toBe('Y 2 más');
    expect(describirDiferencias([])).toEqual([]);
  });
});
