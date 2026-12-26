import { describe, expect, it } from 'vitest';

import { llevaFranjaMes } from './etapa-ruta.rules';

describe('llevaFranjaMes', () => {
  it.each(['/remuneraciones/nominas/abc', '/remuneraciones/nominas/abc?paso=closure'])(
    'una nómina abierta la lleva: %s',
    (ruta) => expect(llevaFranjaMes(ruta)).toBe(true),
  );

  it.each([
    '/',
    '/parametros?pestana=afp',
    '/remuneraciones/novedades-mensuales',
    '/remuneraciones/nominas',
    '/remuneraciones/nominas?periodo=2026-05',
    '/remuneraciones/liquidaciones?liquidacion=3',
    '/pagos',
    '/remuneraciones/declaraciones',
    '/empleados',
  ])('las demás pantallas no: %s', (ruta) => expect(llevaFranjaMes(ruta)).toBe(false));
});
