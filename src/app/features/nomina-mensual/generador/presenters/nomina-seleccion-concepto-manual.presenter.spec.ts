import { describe, expect, it } from 'vitest';

import {
  construirItemsPickerConceptoManual,
  opcionDeConcepto,
} from './nomina-seleccion-concepto-manual.presenter';

describe('nomina-seleccion-concepto-manual.presenter', () => {
  it('construirItemsPickerConceptoManual incluye catálogo y registros operativos', () => {
    const items = construirItemsPickerConceptoManual([
      {
        idConcepto: 1,
        codigo: 'BONO',
        nombre: 'Bono',
        tipo: 'HABER',
        naturaleza: null,
        imponible: true,
        tributable: true,
        codigoLre: null,
      },
      {
        idConcepto: 2,
        codigo: 'PREST',
        nombre: 'Préstamo',
        tipo: 'DESCUENTO',
        naturaleza: null,
        imponible: false,
        tributable: false,
        codigoLre: null,
      },
    ]);

    expect(items.some((item) => item.origen === 'catalogo' && item.codigo === 'BONO')).toBe(true);
    expect(items.some((item) => item.origen === 'operativo' && item.categoria === 'ausencia')).toBe(
      true,
    );
  });

  it('describe cada opción con su categoría y código, sin inventar código a las ausencias', () => {
    const opciones = construirItemsPickerConceptoManual([
      {
        idConcepto: 1,
        codigo: 'C104',
        nombre: 'Bono productividad',
        tipo: 'HABER',
        naturaleza: null,
        imponible: true,
        tributable: true,
        codigoLre: null,
      },
    ]).map(opcionDeConcepto);

    expect(opciones).toContainEqual({
      value: 'cat:1',
      label: 'Bono productividad',
      description: 'Haber, código C104',
    });
    expect(opciones.find((o) => o.value === 'op:AUSENCIA')?.description).not.toContain('código');
  });
});
