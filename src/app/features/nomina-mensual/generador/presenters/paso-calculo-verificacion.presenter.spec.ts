import { describe, expect, it } from 'vitest';

import type { VerificacionCalculoServidor } from '../../models/calculo-servidor-verificacion.models';
import {
  presentarDiferenciasPorTrabajador,
  presentarVerificacionServidor,
} from './paso-calculo-verificacion.presenter';

function verificacion(cambios: Partial<VerificacionCalculoServidor> = {}): VerificacionCalculoServidor {
  return {
    nominaPeriodoId: 'nom-1',
    idCalculoPeriodo: 77,
    coincide: true,
    trabajadoresComparados: 10,
    trabajadoresConDiferencia: 0,
    verificadoAt: '2026-12-06T15:00:00Z',
    diferencias: [],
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
    expect(vista.aviso?.accion).toBe('Ver diferencias por trabajador');
    expect(vista.aviso?.accionIcono).toBeTruthy();

    const varios = presentarVerificacionServidor(verificacion({ coincide: false, trabajadoresConDiferencia: 4 }), 77);
    expect(varios.aviso?.texto).toContain('en 4 trabajadores.');
  });

  describe('presentarDiferenciasPorTrabajador', () => {
    it('agrupa por trabajador con nombre del snapshot, montos en pesos y la diferencia', () => {
      const filas = presentarDiferenciasPorTrabajador(
        [
          { idPersona: 7, campo: 'liquidoAPago', guardado: 2000000, servidor: 731600 },
          { idPersona: 7, campo: 'estado', guardado: 'calculado_preliminar', servidor: 'con_advertencias' },
          { idPersona: 9, campo: 'presencia', guardado: 'presente', servidor: null },
        ],
        [{ idPersona: 7, rut: '11111111-1', nombre: 'Ana Rojas' }],
      );

      expect(filas).toHaveLength(2);
      expect(filas[0].nombre).toBe('Ana Rojas');
      expect(filas[0].lineas[0].campo).toBe('Líquido a pago');
      expect(filas[0].lineas[0].guardado).toBe('$2.000.000');
      expect(filas[0].lineas[0].servidor).toBe('$731.600');
      expect(filas[0].lineas[0].diferencia).toBe('-$1.268.400');
      expect(filas[0].lineas[1]).toEqual({
        campo: 'Estado',
        guardado: 'Calculado',
        servidor: 'Con advertencias',
        diferencia: '—',
      });
      // Sin identidad en el snapshot: se nombra por id.
      expect(filas[1].nombre).toBe('Trabajador 9');
      expect(filas[1].lineas[0]).toMatchObject({ campo: 'Incluido en el cálculo', guardado: 'Sí', servidor: 'No' });
    });
  });
});
