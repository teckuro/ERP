import { describe, expect, it } from 'vitest';

import { esConceptoHorasExtra } from './concepto-horas-extra.rules';

describe('esConceptoHorasExtra', () => {
  it('reconoce el código del catálogo o el del motor', () => {
    expect(esConceptoHorasExtra({ codigo: 'HORAS_EXTRAS' })).toBe(true);
    expect(esConceptoHorasExtra({ codigo: 'HE_PLANTA', codigoMotor: 'hora_extra' })).toBe(true);
  });

  it('no confunde otros conceptos ni la falta de concepto', () => {
    expect(esConceptoHorasExtra({ codigo: 'BONO', codigoMotor: null })).toBe(false);
    expect(esConceptoHorasExtra(null)).toBe(false);
  });
});
