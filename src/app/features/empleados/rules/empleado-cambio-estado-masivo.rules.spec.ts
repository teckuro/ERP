import type { EmpleadoListado } from '../models/empleado-listado.model';
import {
  estadoMasivoDesdeValor,
  estadoResultadoCambioEstado,
  mensajeOmitidos,
  mensajeResultadoCambioEstado,
  seccionesOmitidos,
  separarParaCambioEstado,
} from './empleado-cambio-estado-masivo.rules';

const empleado = (id: number, estado: string, pasoAltaAvanzada: number | null = null) =>
  ({ id, nombre: `Persona ${id}`, estado, pasoAltaAvanzada }) as EmpleadoListado;

describe('estadoMasivoDesdeValor', () => {
  it('acepta solo estados asignables desde la grilla', () => {
    expect(estadoMasivoDesdeValor('suspendido')).toBe('suspendido');
    expect(estadoMasivoDesdeValor('borrador')).toBeNull();
    expect(estadoMasivoDesdeValor('otro')).toBeNull();
    expect(estadoMasivoDesdeValor(undefined)).toBeNull();
  });
});

describe('separarParaCambioEstado', () => {
  it('separa a quienes ya están en el estado y a quienes tienen el alta pendiente', () => {
    const { aCambiar, sinCambio, conAltaPendiente } = separarParaCambioEstado(
      [empleado(1, 'activo'), empleado(2, 'inactivo'), empleado(3, 'en_proceso', 2), empleado(4, 'borrador')],
      'inactivo',
    );

    expect(aCambiar.map((e) => e.id)).toEqual([1]);
    expect(sinCambio.map((e) => e.id)).toEqual([2]);
    expect(conAltaPendiente.map((e) => e.id)).toEqual([3, 4]);
  });
});

describe('mensajes del cambio de estado', () => {
  it('resultado en singular, plural y parcial', () => {
    expect(mensajeResultadoCambioEstado('Inactivo', 1, 0, 1)).toBe('1 empleado quedó en Inactivo.');
    expect(mensajeResultadoCambioEstado('Inactivo', 3, 0, 3)).toBe('3 empleados quedaron en Inactivo.');
    expect(mensajeResultadoCambioEstado('Activo', 1, 1, 3)).toBe(
      '2 de 3 empleados quedaron en Activo. 1 ya lo estaba.',
    );
    expect(mensajeResultadoCambioEstado('Activo', 0, 2, 2)).toBe('Los 2 empleados ya estaban en Activo.');
  });

  it('quienes ya estaban en el estado cuentan como listos', () => {
    expect(estadoResultadoCambioEstado(2, 2)).toBe('success');
    expect(estadoResultadoCambioEstado(1, 2)).toBe('partial');
    expect(estadoResultadoCambioEstado(0, 2)).toBe('error');
  });

  it('detalle de omitidos agrupado por motivo', () => {
    const omitidos = {
      conAltaPendiente: ['Pedro Vera'],
      fichasIncompletas: [],
      sinDatosTermino: ['Ana Rojas'],
      enNominasSinCerrar: [{ id: 2, nombre: 'Luis Soto', periodos: ['2026-06'] }],
    };

    expect(mensajeOmitidos(omitidos, 'Inactivo')).toBe(
      '3 empleados seleccionados no quedaron en Inactivo. Revise los motivos y vuelva a intentarlo.',
    );
    expect(seccionesOmitidos(omitidos).map((s) => [s.title, s.items])).toEqual([
      ['Están en nóminas sin cerrar', ['Luis Soto: Junio 2026']],
      ['Falta fecha de término o causal', ['Ana Rojas']],
      ['Alta sin terminar', ['Pedro Vera']],
    ]);
  });
});
