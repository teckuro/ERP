import { describe, expect, it } from 'vitest';

import type { Clausula } from '../models/plantilla-contrato.model';
import {
  agregarDebajo,
  campoConProblema,
  claveNueva,
  marcasDesconocidas,
  marcasQueFaltan,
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

  it('agrega debajo de la elegida, o al final si no se elige o ya no está', () => {
    expect(claves(agregarDebajo(LISTA, clausula('n'), 'a'))).toBe('anbc');
    expect(claves(agregarDebajo(LISTA, clausula('n'), 'c'))).toBe('abcn');
    expect(claves(agregarDebajo(LISTA, clausula('n')))).toBe('abcn');
    expect(claves(agregarDebajo(LISTA, clausula('n'), 'z'))).toBe('abcn');
    expect(claves(agregarDebajo([], clausula('n')))).toBe('n');
  });

  it('el problema se muestra en el campo que lo tiene', () => {
    expect(campoConProblema(clausula('a', { titulo: ' ' }))).toBe('titulo');
    expect(campoConProblema(clausula('a', { titulo: 'x'.repeat(500) }))).toBe('titulo');
    expect(campoConProblema(clausula('a', { texto: '' }))).toBe('texto');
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

  it('un texto más largo que lo que acepta la base no se guarda', () => {
    expect(problemaClausula(clausula('a', { texto: 'a'.repeat(6001) }), [])).toContain('largo');
    expect(problemaClausula(clausula('a', { titulo: 'a'.repeat(81) }), ['Cargo'])).toContain(
      'largo',
    );
  });

  it('dice qué dato exigido falta, también si está en una cláusula que no va siempre', () => {
    const cargo = { marca: 'Cargo', cuando: 'siempre' } as const;
    expect(marcasQueFaltan([clausula('a')], [cargo])).toEqual([]);
    expect(marcasQueFaltan([clausula('a', { cuando: 'opcional' })], [cargo])).toEqual([cargo]);
    expect(marcasQueFaltan([], [cargo])).toEqual([cargo]);
  });

  it('separa los datos del resto; lo desconocido queda como texto', () => {
    expect(trozosClausula('Como [Cargo], en [X].', ['Cargo'])).toEqual([
      { t: 'Como ', dato: false },
      { t: '[Cargo]', dato: true },
      { t: ', en ', dato: false },
      { t: '[X]', dato: false },
      { t: '.', dato: false },
    ]);
    expect(trozosClausula('', [])).toEqual([]);
  });

  it('con ejemplos muestra el valor; sin ejemplo deja el nombre del dato', () => {
    const trozos = trozosClausula('[Cargo] y [Zona]', ['Cargo', 'Zona'], { Cargo: 'Vendedora' });
    expect(trozos.map(({ t }) => t).join('')).toBe('Vendedora y [Zona]');
  });
});
