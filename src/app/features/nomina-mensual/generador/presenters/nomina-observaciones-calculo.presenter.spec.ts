import { describe, expect, it } from 'vitest';

import { presentarObservacionesCalculo } from './nomina-observaciones-calculo.presenter';

describe('presentarObservacionesCalculo', () => {
  it('explica los códigos conocidos una sola vez y conserva el texto de los demás', () => {
    expect(
      presentarObservacionesCalculo([
        { codigo: 'ENTRADA_SIN_MONTO', mensaje: 'x' },
        { codigo: 'ENTRADA_SIN_MONTO', mensaje: 'y' },
        { codigo: 'OTRO', mensaje: 'Revise el contrato.' },
      ]),
    ).toEqual(['Un movimiento del mes no tiene monto y no se calculó.', 'Revise el contrato.']);
    expect(presentarObservacionesCalculo([])).toEqual([]);
  });
});
