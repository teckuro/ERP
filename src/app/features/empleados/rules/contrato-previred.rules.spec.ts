import { describe, expect, it } from 'vitest';

import { cargasPorTipo, esContratoConPlazo, indefinidoDesde } from './contrato-previred.rules';

describe('cargasPorTipo', () => {
  it('guarda los tipos dentro del total', () => {
    expect(cargasPorTipo({ cargas: 3, cargasMaternales: 1, cargasInvalidas: 1 })).toEqual({
      cargasMaternales: 1,
      cargasInvalidas: 1,
    });
    expect(cargasPorTipo({ cargas: 0, cargasMaternales: 1, cargasInvalidas: null })).toEqual({
      cargasMaternales: 0,
      cargasInvalidas: 0,
    });
  });
});

describe('indefinidoDesde', () => {
  const contrato = {
    relacionLaboral: 'CONTRATO',
    tipoContrato: 'INDEFINIDO',
    indefinidoDesde: '2026-11-10',
  };

  it('se guarda solo en un contrato indefinido', () => {
    expect(indefinidoDesde(contrato)).toBe('2026-11-10');
    expect(indefinidoDesde({ ...contrato, indefinidoDesde: '' })).toBeNull();
    expect(indefinidoDesde({ ...contrato, tipoContrato: 'PLAZO_FIJO' })).toBeNull();
    expect(indefinidoDesde({ ...contrato, relacionLaboral: 'HONORARIOS' })).toBeNull();
  });
});

it('la obra o faena también es un contrato con plazo', () => {
  expect(['PLAZO_FIJO', 'OBRA_SERVICIO', 'INDEFINIDO', null].map(esContratoConPlazo)).toEqual([
    true,
    true,
    false,
    false,
  ]);
});
