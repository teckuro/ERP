import { describe, expect, it } from 'vitest';

import { apartarPuntuacion, lineasTexto, ordinal, sinCortar } from './texto-contrato';

describe('texto de un contrato', () => {
  it('una fecha o un RUT no se parte en el guion; el resto del texto queda igual', () => {
    expect(sinCortar('12-01-2027')).toBe('12-\u206001-\u20602027');
    expect(sinCortar('RUT 27.000.010-K')).toBe('RUT 27.000.010-\u2060K');
    expect(sinCortar('Ñuñoa, post-venta')).toBe('Ñuñoa, post-venta');
  });

  it('numera hasta el máximo de cláusulas de una plantilla', () => {
    expect([1, 9, 10, 11, 20, 23, 40].map(ordinal)).toEqual([
      'Primero',
      'Noveno',
      'Décimo',
      'Décimo primero',
      'Vigésimo',
      'Vigésimo tercero',
      'Cuadragésimo',
    ]);
  });

  it('separa párrafos y puntos de lista, sin líneas vacías', () => {
    expect(lineasTexto([{ t: 'Se obliga a:\n\na) cuidar;\n2. avisar;\n- cumplir.' }])).toEqual([
      { vineta: '', partes: [{ t: 'Se obliga a:' }] },
      { vineta: 'a)', partes: [{ t: 'cuidar;' }] },
      { vineta: '2.', partes: [{ t: 'avisar;' }] },
      { vineta: '-', partes: [{ t: 'cumplir.' }] },
    ]);
    expect(lineasTexto([])).toEqual([]);
  });

  it('un dato con varias líneas sigue siendo el mismo dato en cada una', () => {
    const lineas = lineasTexto([
      { t: 'Haberes: ' },
      { t: '\na) Uno;\nb) Dos', m: 'H' },
      { t: '.' },
    ]);
    expect(lineas).toEqual([
      { vineta: '', partes: [{ t: 'Haberes: ' }] },
      { vineta: 'a)', partes: [{ t: 'Uno;', m: 'H' }] },
      { vineta: 'b)', partes: [{ t: 'Dos', m: 'H' }, { t: '.' }] },
    ]);
  });

  it('un dato que falta se conserva y una inicial no se toma por lista', () => {
    expect(lineasTexto([{ t: null }])).toEqual([{ vineta: '', partes: [{ t: null }] }]);
    expect(lineasTexto([{ t: 'J. Soto firma.' }])[0].vineta).toBe('');
  });

  it('el signo que cierra un dato queda fuera de su marca y el texto no cambia', () => {
    const campo = 'funciones';
    const partes = [{ t: 'Haberes; ' }, { t: 'Dirigir 1.500;', campo }, { t: null, campo }];
    const apartadas = apartarPuntuacion(partes);
    expect(apartadas).toEqual([
      { t: 'Haberes; ' },
      { t: 'Dirigir 1.500', campo },
      { t: ';' },
      { t: null, campo },
    ]);
    expect(apartadas.map(({ t }) => t ?? '').join('')).toBe('Haberes; Dirigir 1.500;');
    expect(apartarPuntuacion([{ t: ';', campo }])).toEqual([{ t: ';', campo }]);
  });
});
