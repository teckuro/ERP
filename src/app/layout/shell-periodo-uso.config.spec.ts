import { describe, expect, it } from 'vitest';

import { resolverUsoPeriodo } from './shell-periodo-uso.config';

describe('shell-periodo-uso.config', () => {
  it.each([
    ['/', 'aplica'],
    ['/empleados/42', 'aplica'],
    ['/remuneraciones/novedades-mensuales', 'aplica'],
    ['/remuneraciones/haberes-descuentos?persona=3', 'aplica'],
    ['/remuneraciones/nominas', 'inicial'],
    ['/remuneraciones/nominas/00000000-0000-0000-0000-000000000001', 'no-aplica'],
    ['/remuneraciones/liquidaciones', 'inicial'],
    ['/remuneraciones/lre', 'inicial'],
    ['/remuneraciones/previred?nominaPeriodoId=1', 'inicial'],
    ['/parametros', 'aplica'],
    ['/empleados', 'no-aplica'],
    ['/empleados/nuevo', 'no-aplica'],
    ['/remuneraciones/liquidaciones/15', 'no-aplica'],
    ['/remuneraciones/conceptos', 'no-aplica'],
    ['/reportes', 'inicial'],
    ['/licencias-medicas', 'aplica'],
    ['/vacaciones', 'no-aplica'],
    ['/finiquitos', 'no-aplica'],
    ['/pagos', 'no-aplica'],
    ['/vencimientos', 'no-aplica'],
  ])('%s → %s', (url, esperado) => {
    expect(resolverUsoPeriodo(url)).toBe(esperado);
  });
});
