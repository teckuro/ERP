import { describe, expect, it } from 'vitest';

import type { VerificacionCalculoServidor } from '../../models/calculo-servidor-verificacion.models';
import { presentarVerificacionServidor } from './paso-calculo-verificacion.presenter';

function verificacion(cambios: Partial<VerificacionCalculoServidor> = {}): VerificacionCalculoServidor {
  return {
    nominaPeriodoId: 'nom-1',
    idCalculoPeriodo: 77,
    coincide: true,
    trabajadoresComparados: 10,
    trabajadoresConDiferencia: 0,
    verificadoAt: '2026-12-06T15:00:00Z',
    ...cambios,
  };
}

describe('presentarVerificacionServidor', () => {
  it('marca verificado si coincide con el cálculo vigente', () => {
    expect(presentarVerificacionServidor(verificacion(), 77)).toEqual({ verificado: true, aviso: null });
  });

  it('ignora la verificación de un cálculo anterior', () => {
    expect(presentarVerificacionServidor(verificacion({ coincide: false, trabajadoresConDiferencia: 3 }), 78)).toEqual({
      verificado: false,
      aviso: null,
    });
  });

  it('sin verificación o sin cálculo vigente no muestra nada', () => {
    expect(presentarVerificacionServidor(null, 77)).toEqual({ verificado: false, aviso: null });
    expect(presentarVerificacionServidor(verificacion(), null)).toEqual({ verificado: false, aviso: null });
  });

  it('avisa cuántos trabajadores difieren, sin bloquear', () => {
    const vista = presentarVerificacionServidor(verificacion({ coincide: false, trabajadoresConDiferencia: 1 }), 77);
    expect(vista.verificado).toBe(false);
    expect(vista.aviso?.tono).toBe('revisar');
    expect(vista.aviso?.texto).toContain('en 1 trabajador.');

    const varios = presentarVerificacionServidor(verificacion({ coincide: false, trabajadoresConDiferencia: 4 }), 77);
    expect(varios.aviso?.texto).toContain('en 4 trabajadores.');
  });
});
