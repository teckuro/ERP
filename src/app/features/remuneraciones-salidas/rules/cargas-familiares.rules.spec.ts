import { describe, expect, it } from 'vitest';

import { cargasPagadas, repartirCargas } from './cargas-familiares.rules';

describe('repartirCargas', () => {
  it.each([
    ['sin tipos, todas son simples', 3, null, [3, 0, 0]],
    ['descuenta maternales e inválidas del total', 4, [1, 1], [2, 1, 1]],
    ['no informa más que el total', 1, [1, 1], [0, 0, 1]],
    ['sin cargas', 0, [1, 1], [0, 0, 0]],
    ['total vacío', null, null, [0, 0, 0]],
  ] as const)('%s', (_caso, total, tipos, [simples, maternales, invalidas]) => {
    expect(
      repartirCargas(total, tipos && { cargasMaternales: tipos[0], cargasInvalidas: tipos[1] }),
    ).toEqual({ simples, maternales, invalidas });
  });
});

describe('cargasPagadas', () => {
  // Previred, campo 22: simples + 2 × inválidas + maternales.
  it.each([
    [3, 1, 4],
    [2, 0, 2],
    [1, 5, 2],
    [0, 1, 0],
    [2, null, 2],
  ])('%s cargas con %s inválidas se pagan %s veces', (total, invalidas, veces) => {
    expect(cargasPagadas(total, invalidas)).toBe(veces);
  });
});
