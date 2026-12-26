import { describe, expect, it } from 'vitest';

import { vecinosDe } from './vecinos-ficha.rules';

describe('vecinosDe', () => {
  const filas = [{ id: 9 }, { id: 4 }, { id: 7 }];

  it('sigue el orden de las filas, no el de los números', () => {
    expect(vecinosDe(filas, 4)).toEqual({ posicion: 2, total: 3, anterior: 9, siguiente: 7 });
  });

  it('en los extremos no hay a quién seguir', () => {
    expect(vecinosDe(filas, 9)?.anterior).toBeNull();
    expect(vecinosDe(filas, 7)?.siguiente).toBeNull();
    expect(vecinosDe([{ id: 9 }], 9)).toEqual({
      posicion: 1,
      total: 1,
      anterior: null,
      siguiente: null,
    });
  });

  it('fuera del resultado, o sin ficha abierta, no hay lugar que mostrar', () => {
    expect(vecinosDe(filas, 1)).toBeNull();
    expect(vecinosDe(filas, null)).toBeNull();
    expect(vecinosDe([], 9)).toBeNull();
  });
});
