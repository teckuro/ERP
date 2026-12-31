import { describe, expect, it } from 'vitest';

import type { Clausula } from '../models/plantilla-contrato.model';
import { cambiosPlantilla, deshacerCambio, marcarDiferencia } from './cambios-plantilla.rules';

const una = (clave: string, datos: Partial<Clausula> = {}): Clausula => ({
  clave,
  titulo: clave.toUpperCase(),
  texto: `Texto ${clave}.`,
  cuando: 'siempre',
  ...datos,
});
const [a, b, c, d] = ['a', 'b', 'c', 'd'].map((clave) => una(clave));
const BASE = [a, b, c, d];
const resumen = (ahora: readonly Clausula[], antes: readonly Clausula[] = BASE) =>
  cambiosPlantilla(antes, ahora).map(
    ({ clave, tipo, detalles }) => `${clave} ${tipo}: ${detalles.map(({ campo }) => campo)}`,
  );

describe('cambiosPlantilla', () => {
  it('sin cambios no dice nada', () => {
    expect(resumen(BASE)).toEqual([]);
    expect(resumen([], [])).toEqual([]);
  });

  it('separa lo agregado, lo quitado y cada campo que cambió', () => {
    const ahora = [a, una('n'), una('b', { cuando: 'opcional' }), d];
    expect(resumen(ahora)).toEqual([
      'n agregada: texto,cuando',
      'b cambiada: cuando',
      'c quitada: texto',
    ]);
    expect(cambiosPlantilla(BASE, ahora)[1].detalles[0]).toEqual({
      campo: 'cuando',
      antes: 'siempre',
      ahora: 'opcional',
    });
  });

  it('solo cuenta como movida la que se movió, no las que se corrieron', () => {
    expect(resumen([d, a, b, c])).toEqual(['d cambiada: lugar']);
    expect(resumen([b, c, d])).toEqual(['a quitada: texto']);
    expect(cambiosPlantilla(BASE, [d, a, b, c])[0].detalles).toEqual([
      { campo: 'lugar', antes: 'Debajo de «C»', ahora: 'Al comienzo' },
    ]);
  });

  it('en el historial, sin texto en ninguna de las dos es que no cambió', () => {
    const { texto: _, ...sinTexto } = a;
    expect(cambiosPlantilla([sinTexto], [sinTexto])).toEqual([]);
  });
});

describe('deshacerCambio', () => {
  const otra = una('b', { texto: 'Otro.' });
  it('devuelve el texto o el lugar de una sin tocar el resto', () => {
    const n = una('n');
    expect(deshacerCambio(BASE, [a, n, otra, d], 'b')).toEqual([a, n, b, d]);
    expect(deshacerCambio(BASE, [a, n, otra, d], 'c')).toEqual([a, n, otra, c, d]);
    expect(deshacerCambio(BASE, [a, n, otra, d], 'n')).toEqual([a, otra, d]);
    expect(deshacerCambio(BASE, [d, a, b, c], 'd')).toEqual(BASE);
  });

  it('una quitada vuelve al comienzo si ahí estaba, o si no queda nada encima', () => {
    expect(deshacerCambio(BASE, [b, c, d], 'a')).toEqual(BASE);
    expect(deshacerCambio(BASE, [d], 'c')).toEqual([c, d]);
    expect(deshacerCambio(BASE, [], 'c')).toEqual([c]);
  });
});

describe('marcarDiferencia', () => {
  it('marca solo las palabras distintas', () => {
    expect(marcarDiferencia('Serán 42 horas semanales.', 'Serán 40 horas semanales.')).toEqual([
      'Serán ',
      '42',
      ' horas semanales.',
    ]);
    expect(marcarDiferencia('uno uno', 'uno').join('')).toBe('uno uno');
    expect(marcarDiferencia('igual', 'igual')).toEqual(['igual', '', '']);
    expect(marcarDiferencia('todo', '')).toEqual(['todo', '', '']);
  });
});
