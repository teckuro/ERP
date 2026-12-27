import { describe, expect, it } from 'vitest';

import { leerNumero, numeroEditable } from './numero';

describe('leerNumero', () => {
  it.each([
    ['80.000', 80_000],
    ['1,5', 1.5],
    ['1.234.567', 1_234_567],
    ['', null],
    ['abc', null],
  ])('lee %s como se escribe en Chile', (texto, numero) => {
    expect(leerNumero(texto)).toBe(numero);
  });
});

it('numeroEditable vuelve a leerse igual', () => {
  expect(numeroEditable(1.5)).toBe('1,5');
  expect(leerNumero(numeroEditable(80_000))).toBe(80_000);
  expect(numeroEditable(null)).toBe('');
});
