import { describe, expect, it } from 'vitest';

import type { EvaluacionCompletitudEmpleado } from '../utils/empleado-completitud.rules';
import type { PendienteFicha } from './empleado-pendientes-ficha.rules';
import {
  buildFaltantesCriticosDedup,
  construirPuedeValidarRemuneraciones,
} from './ficha-empleado-presentacion.rules';

const COMPLETA: EvaluacionCompletitudEmpleado['completitud'] = {
  porcentaje: 100,
  bloquesCompletos: 5,
  totalBloques: 5,
  completa: true,
  bloquesPendientes: [],
  participaEnNomina: true,
};

function pendiente(
  bloque: PendienteFicha['bloque'],
  mensaje: string,
  obligatorio = true,
): PendienteFicha {
  return { id: `${bloque}.${mensaje}`, bloque, mensaje, obligatorio };
}

function evaluacionMock(
  override: Partial<EvaluacionCompletitudEmpleado> = {},
): EvaluacionCompletitudEmpleado {
  return {
    estadoFicha: 'INCOMPLETO',
    aptoParaRemuneraciones: false,
    bloqueos: [],
    advertencias: [],
    defaultsTecnicosDetectados: [],
    seccionesPendientes: [],
    completitud: COMPLETA,
    pendientes: [],
    ...override,
  };
}

describe('ficha-empleado-presentacion.rules', () => {
  it('deduplica faltantes por bloque y mensaje', () => {
    const faltantes = buildFaltantesCriticosDedup({
      evaluacion: evaluacionMock({
        pendientes: [
          pendiente('pago', 'Reemplace la cuenta bancaria temporal.'),
          pendiente('pago', 'Reemplace la cuenta bancaria temporal.'),
          pendiente('remuneracion', 'Ingrese un sueldo base válido.'),
        ],
      }),
      textoPendiente: (p) => p.mensaje,
    });

    expect(faltantes.map((f) => [f.etiquetaBloque, f.severidad])).toEqual([
      ['Remuneración', 'critico'],
      ['Pago', 'critico'],
    ]);
  });

  it('muestra al menos un faltante de cada bloque antes de repetir bloque', () => {
    const faltantes = buildFaltantesCriticosDedup({
      evaluacion: evaluacionMock({
        pendientes: [
          ...['rut', 'nombres', 'apellido', 'país', 'correo'].map((m) => pendiente('general', m)),
          pendiente('laboral', 'cargo'),
          pendiente('pago', 'banco'),
          pendiente('prevision', 'aviso', false),
        ],
      }),
      textoPendiente: (p) => p.mensaje,
    });

    expect(faltantes.map((f) => f.mensaje)).toEqual(['rut', 'cargo', 'aviso', 'banco', 'nombres']);
    expect(faltantes.find((f) => f.mensaje === 'aviso')?.severidad).toBe('revision');
  });

  it('ofrece validar solo una ficha completa, sin alta en curso y que no esté ya validada', () => {
    const base = {
      evaluacion: evaluacionMock(),
      pasoAltaAvanzada: null,
      estadoLaboral: 'activo',
      estadoFicha: 'INCOMPLETO',
      aptoParaRemuneracionesRegistro: false,
    };
    const puede = (cambio: Partial<typeof base> | { pasoAltaAvanzada: number }) =>
      construirPuedeValidarRemuneraciones({ ...base, ...cambio });

    expect(puede({})).toBe(true);
    expect(puede({ pasoAltaAvanzada: 3 })).toBe(false);
    expect(puede({ estadoLaboral: 'inactivo' })).toBe(false);
    expect(puede({ estadoFicha: 'VALIDO', aptoParaRemuneracionesRegistro: true })).toBe(false);
    expect(puede({ evaluacion: evaluacionMock({ bloqueos: ['Falta el banco'] }) })).toBe(false);
    expect(
      puede({
        evaluacion: evaluacionMock({ completitud: { ...COMPLETA, participaEnNomina: false } }),
      }),
    ).toBe(false);
  });
});
