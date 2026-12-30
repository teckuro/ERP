import { describe, expect, it } from 'vitest';

import type { Clausula } from '../models/plantilla-contrato.model';
import {
  claveNueva,
  marcasDesconocidas,
  moverClausula,
  problemaClausula,
  trozosClausula,
} from './plantilla-contrato.rules';

const clausula = (clave: string, datos: Partial<Clausula> = {}): Clausula => ({
  clave,
  titulo: 'Título',
  texto: 'Texto con [Cargo].',
  cuando: 'siempre',
  ...datos,
});
const LISTA = [clausula('a'), clausula('b'), clausula('c')];
const claves = (lista: readonly Clausula[]) => lista.map(({ clave }) => clave).join('');

describe('orden de las cláusulas', () => {
  it('mueve un lugar sin tocar la lista original', () => {
    expect(claves(moverClausula(LISTA, 'b', -1))).toBe('bac');
    expect(claves(moverClausula(LISTA, 'b', 1))).toBe('acb');
    expect(claves(LISTA)).toBe('abc');
  });

  it('en el borde o con una clave que no está, queda igual', () => {
    expect(moverClausula(LISTA, 'a', -1)).toBe(LISTA);
    expect(moverClausula(LISTA, 'c', 1)).toBe(LISTA);
    expect(moverClausula(LISTA, 'z', 1)).toBe(LISTA);
  });

  it('la clave de una cláusula propia no se repite', () => {
    expect(claveNueva(LISTA)).toBe('propia-1');
    expect(claveNueva([clausula('propia-1'), clausula('propia-3')])).toBe('propia-2');
  });
});

describe('texto de una cláusula', () => {
  it('reconoce los datos que no existen, una vez cada uno', () => {
    expect(marcasDesconocidas('[Cargo] [cargo] [] [cargo]', ['Cargo'])).toEqual(['cargo', '']);
    expect(marcasDesconocidas('Sin datos', ['Cargo'])).toEqual([]);
  });

  it('dice qué falta para guardar', () => {
    expect(problemaClausula(clausula('a'), ['Cargo'])).toBe('');
    expect(problemaClausula(clausula('a', { titulo: ' ' }), ['Cargo'])).toContain('título');
    expect(problemaClausula(clausula('a', { texto: '\n' }), ['Cargo'])).toContain('texto');
    expect(problemaClausula(clausula('a'), [])).toContain('[Cargo] no existe');
  });

  it('separa los datos del resto; lo desconocido queda como texto', () => {
    expect(trozosClausula('Como [Cargo], en [X].', ['Cargo'])).toEqual([
      { texto: 'Como ', dato: false },
      { texto: '[Cargo]', dato: true },
      { texto: ', en ', dato: false },
      { texto: '[X]', dato: false },
      { texto: '.', dato: false },
    ]);
    expect(trozosClausula('', [])).toEqual([]);
  });
});
