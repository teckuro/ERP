import { describe, expect, it } from 'vitest';

import { etapaDeRuta } from './etapa-ruta.rules';

describe('etapaDeRuta', () => {
  it('reconoce las seis pantallas del proceso, también una nómina abierta', () => {
    expect(etapaDeRuta('/parametros?pestana=afp')).toBe('parametros');
    expect(etapaDeRuta('/remuneraciones/novedades-mensuales')).toBe('movimientos');
    expect(etapaDeRuta('/remuneraciones/nominas/abc')).toBe('nomina');
    expect(etapaDeRuta('/remuneraciones/liquidaciones?liquidacion=3')).toBe('liquidaciones');
    expect(etapaDeRuta('/pagos')).toBe('pagos');
    expect(etapaDeRuta('/remuneraciones/declaraciones')).toBe('declaraciones');
  });

  it('Resumen lleva la franja sin estar en una etapa', () => {
    expect(etapaDeRuta('/')).toBe('resumen');
  });

  it('las demás pantallas no la llevan', () => {
    for (const ruta of [
      '/empleados',
      '/remuneraciones/conceptos',
      '/pagos-extra',
      '/vencimientos',
    ]) {
      expect(etapaDeRuta(ruta)).toBeNull();
    }
  });
});
