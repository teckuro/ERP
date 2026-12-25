import { describe, expect, it } from 'vitest';

import {
  capitalizarTextoEmpleado,
  crearAccionesMasivasEstadoEmpleado,
  crearColumnasGridTablaEmpleados,
  crearFiltrosGridTablaEmpleados,
  detalleAptitudListado,
  etiquetaAptitudListado,
  etiquetaEstadoEmpleado,
  formatearFechaIngresoListado,
  formatearSueldoListado,
  tonoEstadoListado,
  totalSueldosListado,
  vistasConCantidad,
} from './tabla-empleados-listado.presenter';

describe('tabla-empleados-listado.presenter', () => {
  describe('capitalizarTextoEmpleado', () => {
    it('pone en mayúscula solo la primera letra', () => {
      expect(capitalizarTextoEmpleado('jefe de turno')).toBe('Jefe de turno');
      expect(capitalizarTextoEmpleado('de turno')).toBe('De turno');
    });

    it('no reescribe el resto del texto guardado', () => {
      expect(capitalizarTextoEmpleado('Jefe de Turno')).toBe('Jefe de Turno');
      expect(capitalizarTextoEmpleado('Asistente de RR.HH.')).toBe('Asistente de RR.HH.');
      expect(capitalizarTextoEmpleado('JEFE DE TURNO')).toBe('JEFE DE TURNO');
    });

    it('respeta paréntesis, espacios y vacíos', () => {
      expect(capitalizarTextoEmpleado('diseñadora (honorarios)')).toBe('Diseñadora (honorarios)');
      expect(capitalizarTextoEmpleado('  analista  ')).toBe('Analista');
      expect(capitalizarTextoEmpleado('')).toBe('');
    });
  });


  it('crearColumnasGridTablaEmpleados incluye acciones y avance', () => {
    const columnas = crearColumnasGridTablaEmpleados();
    expect(columnas.some((c) => c.id === 'acciones')).toBe(true);
    expect(columnas.some((c) => c.id === 'avance')).toBe(true);
  });

  it('crearFiltrosGridTablaEmpleados busca por nombre o RUT y filtra por estado y ficha', () => {
    const filtros = crearFiltrosGridTablaEmpleados();
    const buscar = filtros.find((f) => f.id === 'busqueda')!.predicate!;
    const ana = { nombre: 'Ana María Ríos', rut: '11.000.003-1' } as never;
    expect(buscar(ana, 'rios ana')).toBe(true);
    expect(buscar(ana, '11000003')).toBe(true);
    expect(buscar(ana, '11.000.003-1')).toBe(true);
    expect(buscar(ana, 'soto')).toBe(false);
    expect(buscar(ana, '  ')).toBe(true);
    expect(filtros.some((f) => f.id === 'estado')).toBe(true);
    expect(filtros.some((f) => f.id === 'situacionFicha')).toBe(true);
  });

  it('filtro situacionFicha incompletas usa predicate', () => {
    const filtro = crearFiltrosGridTablaEmpleados({ filtroInicial: 'incompletas' }).find(
      (f) => f.id === 'situacionFicha',
    );
    expect(filtro?.initialValue).toBe('incompletas');
    expect(
      filtro?.predicate?.(
        {
          estado: 'activo',
          estadoFicha: 'INCOMPLETO',
          aptoParaRemuneraciones: false,
          pasoAltaAvanzada: null,
        } as never,
        'incompletas',
      ),
    ).toBe(true);
    expect(
      filtro?.predicate?.(
        {
          estado: 'activo',
          estadoFicha: 'VALIDO',
          aptoParaRemuneraciones: true,
          pasoAltaAvanzada: null,
        } as never,
        'incompletas',
      ),
    ).toBe(false);
  });

  it('el detalle nombra los bloques que faltan como en la ficha', () => {
    const fila = {
      estado: 'en_proceso',
      estadoFicha: 'INCOMPLETO',
      aptoParaRemuneraciones: false,
      pasoAltaAvanzada: null,
      completitud: {
        porcentaje: 40,
        bloquesCompletos: 2,
        totalBloques: 5,
        completa: false,
        bloquesPendientes: ['general', 'laboral', 'remuneracion'],
        participaEnNomina: true,
      },
    } as never;

    expect(etiquetaAptitudListado(fila)).toBe('Faltan datos');
    expect(detalleAptitudListado(fila)).toBe(
      'Faltan datos. Falta completar: General, Laboral, Remuneración.',
    );
  });

  it('suma los sueldos por moneda sin mezclar UF con pesos', () => {
    const empleado = (sueldoBase: number, monedaContrato: string | null) =>
      ({ sueldoBase, monedaContrato }) as never;

    expect(formatearSueldoListado(empleado(900000, null))).toBe('$900.000');
    expect(formatearSueldoListado(empleado(35.5, 'UF'))).toBe('UF 35,5');
    expect(formatearSueldoListado(empleado(0, 'CLP'))).toBe('—');
    expect(totalSueldosListado([])).toBe('$0');
    expect(
      totalSueldosListado([empleado(35.5, 'UF'), empleado(900000, 'CLP'), empleado(100000, null)]),
    ).toBe('$1.000.000 + UF 35,5');
  });

  it('cada vista cuenta a sus personas y un inactivo queda fuera de la nómina', () => {
    const persona = (estado: string, pasoAltaAvanzada: number | null = null) =>
      ({ estado, pasoAltaAvanzada, estadoFicha: 'VALIDO', aptoParaRemuneraciones: true }) as never;
    const personas = [persona('activo'), persona('inactivo'), persona('borrador', 2)];

    expect(vistasConCantidad(personas).map((vista) => vista.count)).toEqual([1, 1, 3]);
    expect(etiquetaAptitudListado(personas[1])).toBe('Fuera de nómina');
    expect(etiquetaAptitudListado(personas[2])).toBe('Paso 3 de 10');
    expect([personas[0], personas[1], personas[2]].map(tonoEstadoListado)).toEqual([
      'listo',
      'neutro',
      'pendiente',
    ]);
  });

  it('etiquetas y formato', () => {
    expect(etiquetaEstadoEmpleado('activo')).toBe('Activo');
    expect(formatearFechaIngresoListado('01/05/2024')).toBe('01-05-2024');
    expect(crearAccionesMasivasEstadoEmpleado().length).toBeGreaterThan(3);
  });
});
