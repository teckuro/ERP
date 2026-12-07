import { describe, expect, it } from 'vitest';

import type { VerificacionCalculoServidor } from '../../models/calculo-servidor-verificacion.models';
import {
  ID_AVISO_VERIFICACION_SERVIDOR,
  ID_AVISO_VERIFICAR_SERVIDOR,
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
    expect(presentarVerificacionServidor(verificacion(), 77)).toEqual({ verificado: true, verificando: false, aviso: null });
  });

  it('ignora la verificación de un cálculo anterior', () => {
    expect(presentarVerificacionServidor(verificacion({ coincide: false, trabajadoresConDiferencia: 3 }), 78)).toEqual({
      verificado: false,
      verificando: false,
      aviso: null,
    });
  });

  it('sin verificación o sin cálculo vigente no muestra nada', () => {
    expect(presentarVerificacionServidor(null, 77)).toEqual({ verificado: false, verificando: false, aviso: null });
    expect(presentarVerificacionServidor(verificacion(), null)).toEqual({ verificado: false, verificando: false, aviso: null });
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

  it('mientras el servidor verifica no muestra aviso ni «verificado»', () => {
    const vista = presentarVerificacionServidor(verificacion({ coincide: false, trabajadoresConDiferencia: 2 }), 77, {
      fase: 'verificando',
      obligatoria: true,
    });
    expect(vista).toEqual({ verificado: false, verificando: true, aviso: null });
  });

  it('con verificación obligatoria, las diferencias advierten que no podrá aprobar', () => {
    const vista = presentarVerificacionServidor(verificacion({ coincide: false, trabajadoresConDiferencia: 2 }), 77, {
      obligatoria: true,
    });
    expect(vista.aviso?.id).toBe(ID_AVISO_VERIFICACION_SERVIDOR);
    expect(vista.aviso?.texto).toContain('No podrá aprobar la nómina hasta que el cálculo coincida.');
  });

  it('si la verificación falló ofrece verificar de nuevo', () => {
    const vista = presentarVerificacionServidor(null, 77, { fase: 'error', puedeVerificar: true });
    expect(vista.aviso?.id).toBe(ID_AVISO_VERIFICAR_SERVIDOR);
    expect(vista.aviso?.texto).toBe('No fue posible verificar el cálculo en el servidor.');
    expect(vista.aviso?.accion).toBe('Verificar de nuevo en el servidor');
    expect(vista.aviso?.accionIcono).toBeTruthy();
  });

  it('obligatoria y sin verificación del cálculo vigente: avisa que no podrá aprobar', () => {
    const anterior = verificacion({ idCalculoPeriodo: 76 });
    const vista = presentarVerificacionServidor(anterior, 77, { obligatoria: true, puedeVerificar: true });
    expect(vista.verificado).toBe(false);
    expect(vista.aviso?.id).toBe(ID_AVISO_VERIFICAR_SERVIDOR);
    expect(vista.aviso?.texto).toContain('no podrá aprobar la nómina');
    expect(vista.aviso?.accion).toBe('Verificar de nuevo en el servidor');
  });

  it('obligatoria sin verificación activa en la instalación: pide avisar al administrador, sin botón', () => {
    const vista = presentarVerificacionServidor(null, 77, { obligatoria: true, puedeVerificar: false });
    expect(vista.aviso?.texto).toContain('Avise al administrador.');
    expect(vista.aviso?.accion).toBeUndefined();
  });

  it('no obligatoria y sin verificación: no muestra nada', () => {
    expect(presentarVerificacionServidor(null, 77, { puedeVerificar: true })).toEqual({
      verificado: false,
      verificando: false,
      aviso: null,
    });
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
