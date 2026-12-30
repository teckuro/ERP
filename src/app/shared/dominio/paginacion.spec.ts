import { describe, expect, it, vi } from 'vitest';

import { leerPorBloques, leerTodasLasFilas } from './paginacion';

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

describe('leerPorBloques', () => {
  it('reparte los ids en consultas cortas y junta los resultados en orden', async () => {
    const ids = filas(400);
    const pagina = vi.fn((bloque: number[]) => Promise.resolve({ data: bloque, error: null }));
    expect((await leerPorBloques(ids, pagina)).data).toEqual(ids);
    expect(pagina.mock.calls.map(([bloque]) => bloque.length)).toEqual([150, 150, 100]);
  });

  it('informa el error de cualquier bloque', async () => {
    const pagina = (bloque: number[]) =>
      Promise.resolve(
        bloque[0] === 0 ? { data: bloque, error: null } : { data: null, error: 'sin red' },
      );
    expect((await leerPorBloques(filas(200), pagina)).error).toBe('sin red');
  });
});
