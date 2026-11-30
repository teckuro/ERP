import { describe, expect, it } from 'vitest';

import type { EvaluacionCompletitudEmpleado } from '../utils/empleado-completitud.rules';
import type { PendienteFicha } from './empleado-pendientes-ficha.rules';
import {
  buildExpedienteNavItems,
  buildFaltantesCriticosDedup,
  buildFichaEstadoPanelVm,
  buildFichaOperativeProgress,
  buildMotivoPrincipal,
  buildVisorEstadoFicha,
  TOTAL_BLOQUES_OPERATIVOS_FICHA,
  mapearEstadoTabAEstadoNavegacion,
  resolveAccionPrincipalTab,
  type EstadoTabFichaEmpleado,
  type ClaveTabFichaEmpleado,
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
  it('mapea tab activo a en-curso en el rail', () => {
    expect(mapearEstadoTabAEstadoNavegacion('warning', true)).toBe('en-curso');
    expect(mapearEstadoTabAEstadoNavegacion('complete', false)).toBe('listo');
    expect(mapearEstadoTabAEstadoNavegacion('blocking', false)).toBe('critico');
  });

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

  it('prioriza motivo de pago cuando hay bloqueo bancario', () => {
    const faltantes = buildFaltantesCriticosDedup({
      evaluacion: evaluacionMock({
        pendientes: [pendiente('pago', 'Reemplace la cuenta bancaria temporal.')],
      }),
      textoPendiente: (p) => p.mensaje,
    });

    expect(
      buildMotivoPrincipal({
        evaluacion: evaluacionMock(),
        faltantes,
        aptoParaRemuneraciones: false,
        estadoFichaValido: false,
      }),
    ).toContain('Pago impide');
  });

  it('resuelve accion principal hacia pago', () => {
    const evaluacion = evaluacionMock({
      pendientes: [pendiente('pago', 'Ingrese una cuenta bancaria real.')],
    });
    const faltantes = buildFaltantesCriticosDedup({
      evaluacion,
      textoPendiente: (p) => p.mensaje,
    });

    expect(resolveAccionPrincipalTab(faltantes, evaluacion)).toBe('pago');
  });

  it('construye items de navegacion del expediente', () => {
    const items = buildExpedienteNavItems({
      tabs: [
        { id: 'general', label: 'General' },
        { id: 'pago', label: 'Pago' },
      ],
      tabActivo: 'general',
      estadoTab: (id) => (id === 'general' ? 'warning' : 'blocking'),
    });

    expect(items[0].estado).toBe('en-curso');
    expect(items[1].estado).toBe('critico');
  });

  it('el avance es el de la regla única, sin piso para el alta en borrador', () => {
    const progress = buildFichaOperativeProgress(
      evaluacionMock({
        completitud: {
          ...COMPLETA,
          porcentaje: 60,
          bloquesCompletos: 3,
          completa: false,
          bloquesPendientes: ['remuneracion', 'pago'],
        },
      }),
    );

    expect(progress).toEqual({
      porcentajeAvance: 60,
      bloquesOperativosCompletos: 3,
      totalBloquesOperativos: TOTAL_BLOQUES_OPERATIVOS_FICHA,
    });
  });

  it('registro apto con la ficha incompleta no se muestra como apta', () => {
    const vm = buildFichaEstadoPanelVm({
      evaluacion: evaluacionMock({
        bloqueos: ['Selecciona la comuna del domicilio contractual'],
        seccionesPendientes: ['identidad'],
        completitud: {
          ...COMPLETA,
          porcentaje: 80,
          bloquesCompletos: 4,
          completa: false,
          bloquesPendientes: ['general'],
        },
      }),
      pasoAltaAvanzada: null,
      estadoFicha: 'VALIDO',
      estadoLaboral: 'activo',
      aptoParaRemuneracionesRegistro: true,
      estadoTab: () => 'complete',
      textoPendiente: (p) => p.mensaje,
    });

    expect(vm.remuneracionesLabel).toBe('No apta para remuneraciones');
    expect(vm.visorLabel).not.toBe('Listo');
    expect(vm.etiquetaAccionPrincipalEvaluada).toBe('Revisar pendientes');
  });

  it('honorarios completo no ofrece validar ni cuenta como pendiente', () => {
    const vm = buildFichaEstadoPanelVm({
      evaluacion: evaluacionMock({
        aptoParaRemuneraciones: true,
        completitud: { ...COMPLETA, totalBloques: 3, bloquesCompletos: 3, participaEnNomina: false },
      }),
      pasoAltaAvanzada: null,
      estadoFicha: 'VALIDO',
      estadoLaboral: 'activo',
      aptoParaRemuneracionesRegistro: false,
      estadoTab: () => 'complete',
      textoPendiente: (p) => p.mensaje,
    });

    expect(vm.puedeValidarRemuneraciones).toBe(false);
    expect(vm.remuneracionesLabel).toBe('No aplica a nómina (honorarios)');
    expect(vm.motivoPrincipal).toBe('Los honorarios no participan en la nómina mensual.');
  });

  it('ficha apta reporta 100% y 5 de 5', () => {
    const vm = buildFichaEstadoPanelVm({
      evaluacion: evaluacionMock({ aptoParaRemuneraciones: true, estadoFicha: 'VALIDO' }),
      pasoAltaAvanzada: null,
      estadoFicha: 'VALIDO',
      estadoLaboral: 'activo',
      aptoParaRemuneracionesRegistro: true,
      estadoTab: () => 'complete',
      textoPendiente: (p) => p.mensaje,
    });

    expect(vm.porcentajeAvance).toBe(100);
    expect(vm.bloquesOperativosCompletos).toBe(5);
    expect(vm.totalBloquesOperativos).toBe(5);
    expect(vm.visorLabel).toBe('Listo');
    expect(vm.shellTone).toBe('success');
    expect(vm.remuneracionesLabel).toBe('Apta para remuneraciones');
  });

  it('visor en proceso para trabajador en_proceso', () => {
    expect(
      buildVisorEstadoFicha({
        evaluacion: evaluacionMock({ bloqueos: ['Falta contrato'] }),
        pasoAltaAvanzada: null,
        estadoFicha: 'INCOMPLETO',
        estadoLaboral: 'en_proceso',
        aptitud: 'no_apta',
      }),
    ).toEqual({ label: 'En curso', tone: 'warning' });
  });

  it('arma hint de accion para completar pago', () => {
    const vm = buildFichaEstadoPanelVm({
      evaluacion: evaluacionMock({
        bloqueos: ['Reemplaza la cuenta bancaria temporal.'],
        seccionesPendientes: ['pago'],
        pendientes: [pendiente('pago', 'Reemplace la cuenta bancaria temporal.')],
      }),
      pasoAltaAvanzada: null,
      estadoFicha: 'INCOMPLETO',
      estadoLaboral: 'activo',
      aptoParaRemuneracionesRegistro: false,
      estadoTab: (id) => (id === 'pago' ? 'blocking' : 'complete'),
      textoPendiente: (p) => p.mensaje,
    });

    expect(vm.etiquetaAccion).toBe('Completar datos de pago');
    expect(vm.ayudaAccion).toContain('datos de pago');
  });
});
