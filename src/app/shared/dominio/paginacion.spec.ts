import { describe, expect, it, vi } from 'vitest';

import { leerTodasLasFilas } from './paginacion';

const filas = (n: number) => Array.from({ length: n }, (_, i) => i);

describe('leerTodasLasFilas', () => {
  it('junta las páginas hasta que una viene incompleta', async () => {
    const todas = filas(2_003);
    const pagina = vi.fn((desde: number, hasta: number) =>
      Promise.resolve({ data: todas.slice(desde, hasta + 1), error: null }),
    );
    expect((await leerTodasLasFilas(pagina)).data).toEqual(todas);
    expect(pagina.mock.calls).toEqual([
      [0, 999],
      [1000, 1999],
      [2000, 2999],
    ]);
  });

  it('ante un error no devuelve filas a medias', async () => {
    const pagina = (desde: number) =>
      Promise.resolve(
        desde === 0 ? { data: filas(1000), error: null } : { data: null, error: 'sin red' },
      );
    expect(await leerTodasLasFilas(pagina)).toEqual({ data: [], error: 'sin red' });
  });
});
