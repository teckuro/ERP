import { describe, expect, it } from 'vitest';

import { leerPlanilla } from '../../features/nomina-mensual/novedades/utils/leer-planilla.util';
import { armarXlsx, crc32 } from './xlsx';

const releer = (filas: (string | number)[][]) =>
  leerPlanilla(new File([armarXlsx(filas)], 'prueba.xlsx'));

describe('xlsx', () => {
  it('calcula el CRC32 estándar', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
  });

  it('conserva ceros iniciales, tildes, símbolos de XML y números', async () => {
    const filas = [
      ['Número de cuenta', 'Nombre', 'Monto'],
      ['000123456', 'Ñandú & <Prueba> "Uno"', 850000],
    ];
    expect(await releer(filas)).toEqual([
      ['Número de cuenta', 'Nombre', 'Monto'],
      ['000123456', 'Ñandú & <Prueba> "Uno"', '850000'],
    ]);
  });

  it('neutraliza los textos que parten como fórmula', async () => {
    const [fila] = await releer([['=1+1', '+56', '-2', '@x']]);
    expect(fila).toEqual(["'=1+1", "'+56", "'-2", "'@x"]);
  });

  it('las celdas de texto no llevan fórmulas', () => {
    const xml = new TextDecoder().decode(armarXlsx([['=HYPERLINK("x")']]));
    expect(xml).toContain('t="inlineStr"');
    expect(xml).not.toContain('<f>');
  });

  it('nombra las columnas después de la Z', () => {
    const xml = new TextDecoder().decode(armarXlsx([Array.from({ length: 28 }, () => 'a')]));
    expect(xml).toContain('r="AB1"');
  });
});
