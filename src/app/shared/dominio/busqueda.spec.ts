import { contieneBusqueda, normalizarTexto, textoBusqueda } from './busqueda';

describe('búsqueda en las grillas', () => {
  const fila = { busqueda: textoBusqueda(['Ángela  Muñoz', null], '11.111.111-K') };

  it('ignora tildes, mayúsculas y espacios de más', () => {
    expect(normalizarTexto('  Ángela   MUÑOZ ')).toBe('angela munoz');
    expect(contieneBusqueda(fila, 'munoz ANGELA')).toBe(true);
    expect(contieneBusqueda(fila, 'munoz pedro')).toBe(false);
  });

  it('encuentra el RUT con y sin puntos', () => {
    expect(contieneBusqueda(fila, '11.111.111-k')).toBe(true);
    expect(contieneBusqueda(fila, '11111111K')).toBe(true);
  });

  it('sin texto calzan todas', () => {
    expect(contieneBusqueda(fila, '')).toBe(true);
    expect(contieneBusqueda(fila, null)).toBe(true);
  });
});
