import { describe, expect, it } from 'vitest';

import { leerEnvio, resumirExportaciones, validarEnvio } from './envio-declaracion.rules';

const limites = { desde: '2026-11-01', hoy: '2026-12-22' };

describe('envío de una declaración', () => {
  it('lee solo un envío completo', () => {
    expect(leerEnvio({ envio: { folio: '88', fecha: '2026-12-11' } })).toEqual({
      folio: '88',
      fecha: '2026-12-11',
    });
    for (const metadata of [
      null,
      {},
      { envio: null },
      { envio: { folio: '88' } },
      { envio: { folio: '88', fecha: 'ayer' } },
    ]) {
      expect(leerEnvio(metadata)).toBeNull();
    }
  });

  it('valida el número y que la fecha esté entre el mes declarado y hoy', () => {
    expect(validarEnvio({ folio: ' 8841207 ', fecha: '2026-12-22' }, limites)).toEqual({});
    expect(validarEnvio({ folio: ' ', fecha: '' }, limites)).toEqual({
      folio: 'Escriba el número.',
      fecha: 'Indique una fecha hasta hoy.',
    });
    expect(validarEnvio({ folio: '<b>1', fecha: '2026-12-23' }, limites)).toHaveProperty('folio');
    expect(validarEnvio({ folio: '1', fecha: '2026-12-23' }, limites).fecha).toContain('hasta hoy');
    expect(validarEnvio({ folio: '1', fecha: '2026-10-31' }, limites).fecha).toContain('anterior');
  });

  it('el archivo es el del portal, no el CSV, y vale el último envío', () => {
    const csv = { canal: 'csv', envio: null };
    const oficial = { canal: 'oficial', envio: null };
    const envio = (folio: string) => ({
      canal: 'oficial',
      envio: { folio, fecha: '2026-12-11' },
    });
    expect(resumirExportaciones([csv], 'oficial')).toMatchObject({ registro: csv, archivo: null });
    expect(resumirExportaciones([csv, oficial], 'oficial').archivo).toBe(oficial);
    expect(resumirExportaciones([oficial, envio('2'), envio('1')], 'oficial').envio?.folio).toBe(
      '2',
    );
  });
});
