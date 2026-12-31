import { describe, expect, it } from 'vitest';

import type { Clausula } from '../models/plantilla-contrato.model';
import { clausulasDesdeTexto, plantillaDesdePegado, unirLineas } from './pegar-contrato.rules';

const titulos = (texto: string) => clausulasDesdeTexto(texto).map(({ titulo }) => titulo);

describe('pegar un contrato', () => {
  it('separa por ordinales y deja fuera las partes y las firmas', () => {
    const texto = `CONTRATO DE TRABAJO
En Santiago, entre la empresa y la persona:

PRIMERO: El trabajador se obliga a trabajar como vendedor.

SEGUNDO.- JORNADA DE TRABAJO: Será de 42 horas.
a) Lunes a jueves.
b) Viernes.

DÉCIMO TERCERO: Se firma en dos ejemplares.

____________________
FIRMA TRABAJADOR
RUT 1-9`;
    expect(clausulasDesdeTexto(texto)).toEqual([
      { titulo: 'Funciones', texto: 'El trabajador se obliga a trabajar como vendedor.' },
      { titulo: 'Jornada de trabajo', texto: 'Será de 42 horas.\na) Lunes a jueves.\nb) Viernes.' },
      { titulo: 'Ejemplares', texto: 'Se firma en dos ejemplares.' },
    ]);
  });

  it('reconoce «Cláusula primera» y el título en la línea del ordinal', () => {
    expect(titulos('Cláusula primera: De la jornada\nSerá de 42 horas.')).toEqual(['Jornada']);
    expect(titulos('PRIMERO\nUno.\nVIGÉSIMO SEGUNDO: Dos.')).toEqual([
      'Otros acuerdos',
      'Otros acuerdos',
    ]);
  });

  it('sin ordinales usa los números en orden; una lista de adentro no corta la cláusula', () => {
    const texto =
      '1. Funciones: Vender.\n2) OBLIGACIONES: Debe:\n1. avisar;\n2. cumplir.\n3.- Pago. El día 5.';
    expect(clausulasDesdeTexto(texto)).toEqual([
      { titulo: 'Funciones', texto: 'Vender.' },
      { titulo: 'Obligaciones', texto: 'Debe:\n1. avisar;\n2. cumplir.' },
      { titulo: 'Pago', texto: 'El día 5.' },
    ]);
  });

  it('una frase que parte con el ordinal no abre otra cláusula', () => {
    expect(titulos('PRIMERO: Uno.\nPrimero se avisa a la jefatura.')).toHaveLength(1);
  });

  it('sin cláusulas no devuelve nada', () => {
    expect(clausulasDesdeTexto('Un texto cualquiera.')).toEqual([]);
    expect(clausulasDesdeTexto('')).toEqual([]);
  });

  it('une las líneas cortadas de un PDF y respeta los párrafos y las listas', () => {
    const cortado =
      'La persona trabajadora prestará servicios en la casa matriz de la\nEmpresa Demo y en\nsus sucursales.\nOtro párrafo:\na) uno\nb) dos';
    expect(unirLineas(cortado)).toBe(
      'La persona trabajadora prestará servicios en la casa matriz de la Empresa Demo y en sus sucursales.\nOtro párrafo:\na) uno\nb) dos',
    );
  });

  it('conserva las cláusulas que dependen de un dato, antes del cierre y sin repetir claves', () => {
    const actual = (clave: string, cuando: Clausula['cuando']): Clausula => ({
      clave,
      titulo: clave,
      texto: 'x',
      cuando,
    });
    const nuevas = plantillaDesdePegado(
      [
        { titulo: 'A', texto: 'a' },
        { titulo: 'B', texto: 'b' },
      ],
      [actual('cargo', 'siempre'), actual('propia-1', 'dato'), actual('variable', 'variable')],
    );
    expect(nuevas.map(({ clave }) => clave)).toEqual([
      'propia-2',
      'propia-1',
      'variable',
      'propia-3',
    ]);
  });

  it('con el mismo título conserva la clave, y una nueva no usa la de otra', () => {
    const jornada: Clausula = {
      clave: 'jornada',
      titulo: 'Jornada',
      texto: 'x',
      cuando: 'siempre',
    };
    const propia: Clausula = { ...jornada, clave: 'propia-1', titulo: 'Uso de vehículo' };
    const pegadas = ['JORNADA', 'Jornada', 'Ejemplares'].map((titulo) => ({ titulo, texto: 'y' }));
    expect(plantillaDesdePegado(pegadas, [jornada, propia]).map(({ clave }) => clave)).toEqual([
      'jornada',
      'propia-2',
      'propia-3',
    ]);
  });

  // Arts. 22 y 30 del Código del Trabajo.
  it('las horas extraordinarias pegadas van solo con límite de jornada', () => {
    const nuevas = plantillaDesdePegado(
      [
        { titulo: 'Horas extraordinarias', texto: 'a' },
        { titulo: 'Jornada', texto: 'b' },
      ],
      [],
    );
    expect(nuevas.map(({ cuando }) => cuando)).toEqual(['jornada', 'siempre']);
  });
});
