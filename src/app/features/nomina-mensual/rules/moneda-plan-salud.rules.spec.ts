import { describe, expect, it } from 'vitest';

import { resolverMonedaPlanSalud } from './moneda-plan-salud.rules';

const MONEDAS = [
  { value: 1, label: 'Peso chileno', codigo: 'CLP' },
  { value: 2, label: 'Unidad de Fomento', codigo: 'UF' },
  { value: 3, label: 'Unidad Tributaria Mensual', codigo: 'UTM' },
  { value: 4, label: 'UF', codigo: null },
];

describe('resolverMonedaPlanSalud', () => {
  it('reconoce pesos y UF, por código o por nombre', () => {
    expect([1, 2, 4].map((id) => resolverMonedaPlanSalud(id, MONEDAS))).toEqual([
      'CLP',
      'UF',
      'UF',
    ]);
  });

  it('sin moneda, desconocida o de otro tipo no supone pesos', () => {
    expect([null, 99, 3].map((id) => resolverMonedaPlanSalud(id, MONEDAS))).toEqual([
      null,
      null,
      null,
    ]);
  });
});
