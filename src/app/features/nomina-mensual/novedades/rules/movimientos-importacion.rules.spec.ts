import { describe, expect, it } from 'vitest';

import { presentarMovimientos, presentarPersonas } from '../presenters/movimientos-vista.presenter';
import {
  CONCEPTO_DESCUENTO,
  conceptoFicticio,
  empleadoFicticio,
  novedadFicticia,
} from '../testing/movimientos.fixtures';
import {
  analizarImportacion,
  leerMontoEntero,
  MAXIMO_FILAS_IMPORTACION,
} from './movimientos-importacion.rules';

const empleados = [
  empleadoFicticio(),
  empleadoFicticio({ id: 2, nombre: 'Luis Muñoz Leiva', rut: '22.222.222-2' }),
  empleadoFicticio({ id: 3, nombre: 'Luis Muñoz Leiva', rut: '12.345.678-K' }),
];
const conceptos = [
  conceptoFicticio(),
  CONCEPTO_DESCUENTO,
  conceptoFicticio({ idConcepto: 8, codigo: 'COM1', nombre: 'Comisión' }),
  conceptoFicticio({ idConcepto: 9, codigo: 'COM2', nombre: 'Comisión' }),
];
const fuentes = {
  personas: presentarPersonas(empleados),
  conceptos,
  movimientos: presentarMovimientos({
    periodo: '2026-12',
    empleados,
    conceptos,
    asignaciones: [],
    valores: { uf: null, utm: null },
    novedades: [
      novedadFicticia({ monto: 50_000 }),
      novedadFicticia({ idNovedad: 101, monto: 70_000, estado: 'anulada' }),
    ],
  }),
};
const TITULOS = ['RUT o nombre', 'Concepto', 'Monto'];
const analizar = (...filas: string[][]) => analizarImportacion([TITULOS, ...filas], fuentes);

describe('analizarImportacion', () => {
  it('reconoce por RUT, nombre o código sin importar tildes ni mayúsculas', () => {
    const resultado = analizar(
      ['111111111', 'bono de produccion', '84.500'],
      ['  ana prueba  ROJAS ', 'PREST', '$ 1.000'],
      ['12345678-k', 'com1', '20000'],
    );
    expect(resultado.conProblema).toEqual([]);
    expect(
      resultado.listas.map((f) => [f.fila, f.persona.idPersona, f.concepto.idConcepto, f.monto]),
    ).toEqual([
      [2, 1, 5, 84_500],
      [3, 1, 6, 1000],
      [4, 3, 8, 20_000],
    ]);
  });

  it.each([
    [['Pedro Soto Díaz', 'BONO', '1000'], 'no está en la dotación'],
    [['', 'BONO', '1000'], 'falta el RUT o el nombre'],
    [['Luis Muñoz Leiva', 'BONO', '1000'], 'hay más de una persona con ese nombre, use el RUT'],
    [['11.111.111-1', '', '1000'], 'falta el concepto'],
    [['11.111.111-1', 'Aguinaldo', '1000'], 'no existe el concepto «Aguinaldo»'],
    [['11.111.111-1', 'Comisión', '1000'], 'hay más de un concepto «Comisión», use el código'],
    [['11.111.111-1', 'BONO', ''], 'falta el monto'],
    [['11.111.111-1', 'BONO', 'mil'], 'el monto no es un número sin decimales'],
    [['11.111.111-1', 'BONO', '0'], 'el monto debe ser mayor que 0'],
    [['11.111.111-1', 'BONO', '-500'], 'el monto debe ser mayor que 0'],
    [['11.111.111-1', 'BONO', '50000'], 'ya está registrado este mes con el mismo monto'],
  ])('fila %j: %s', (fila, problema) => {
    const resultado = analizar(fila);
    expect(resultado.listas).toEqual([]);
    expect(resultado.conProblema[0].problema).toBe(problema);
  });

  it('lo anulado se puede volver a importar y lo repetido en el archivo no', () => {
    const resultado = analizar(
      ['11.111.111-1', 'BONO', '70000'],
      [''],
      ['11.111.111-1', 'BONO', '70.000'],
    );
    expect(resultado.listas).toHaveLength(1);
    expect(resultado.conProblema[0]).toMatchObject({
      fila: 4,
      problema: 'está repetida, es igual a la fila 2',
    });
  });

  it('avisa cuando el archivo completo no sirve', () => {
    expect(analizarImportacion([], fuentes).error).toBe('El archivo está vacío.');
    expect(analizarImportacion([['Persona', 'Valor']], fuentes).error).toContain(
      'La primera fila debe tener',
    );
    expect(analizar().error).toBe('El archivo solo trae los títulos.');
    const muchas = Array.from({ length: MAXIMO_FILAS_IMPORTACION + 1 }, () => ['x', 'y', '1']);
    expect(analizar(...muchas).error).toContain('el máximo es 1000');
  });
});

it.each([
  ['84500', 84_500],
  ['84.500', 84_500],
  ['$ 1.284.500', 1_284_500],
  ['-500', -500],
  ['84,5', null],
  ['84.5', null],
  ['1.2345', null],
  ['', null],
  ['12a', null],
])('leerMontoEntero(%j)', (texto, esperado) => {
  expect(leerMontoEntero(texto)).toBe(esperado);
});
