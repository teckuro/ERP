import { describe, expect, it } from 'vitest';

import { mapPersonaFactorToEmpleado } from '../mappers/empleado-listado.mapper';
import type { EmpleadoListado } from '../models/empleado-listado.model';
import {
  capitalizarTextoEmpleado,
  crearAccionesMasivasEstadoEmpleado,
  crearColumnasGridTablaEmpleados,
  crearFiltrosGridTablaEmpleados,
  departamentoEnTexto,
  detalleAptitudListado,
  etiquetaAptitudListado,
  etiquetaEstadoEmpleado,
  filasArchivoEmpleados,
  fichaPideAccion,
  formatearSueldoListado,
  pendienteListado,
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
    expect(filtro?.initialValue).toEqual(['incompletas']);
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

  describe('Pendientes', () => {
    const persona = (pendientes: { id: string; texto: string }[], apta = false) =>
      ({
        estado: 'activo',
        estadoFicha: apta ? 'VALIDO' : 'INCOMPLETO',
        aptoParaRemuneraciones: apta,
        pasoAltaAvanzada: null,
        pendientes,
      }) as unknown as EmpleadoListado;
    const afp = { id: 'afp', texto: 'Falta la AFP' };
    const cuenta = { id: 'cuenta', texto: 'Falta la cuenta bancaria' };
    const personas = [persona([cuenta, afp]), persona([cuenta]), persona([], true)];
    const filtro = crearFiltrosGridTablaEmpleados({ empleados: personas }).find(
      ({ id }) => id === 'situacionFicha',
    )!;
    const cumplen = (...valor: string[]) => personas.map((p) => filtro.predicate!(p, valor));

    it('ofrece la situación de la ficha y los datos que faltan, primero el más repetido', () => {
      expect(filtro.options).toEqual([
        { value: 'incompletas', label: 'Con pendientes' },
        { value: 'por_validar', label: 'Por validar' },
        { value: 'aptas', label: 'Al día' },
        { value: 'cuenta', label: 'Falta la cuenta bancaria' },
        { value: 'afp', label: 'Falta la AFP' },
      ]);
    });

    it('basta con cumplir una de las opciones elegidas', () => {
      expect(cumplen('afp')).toEqual([true, false, false]);
      expect(cumplen('afp', 'aptas')).toEqual([true, false, true]);
      expect(cumplen('incompletas')).toEqual([true, true, false]);
    });

    it('la fila nombra lo primero que falta y el detalle, todo', () => {
      expect(pendienteListado(personas[0])).toEqual({ texto: 'Falta la cuenta bancaria', mas: 1 });
      expect(pendienteListado(personas[2])).toEqual({ texto: 'Al día', mas: 0 });
      expect(detalleAptitudListado(personas[0])).toBe('Falta la cuenta bancaria. Falta la AFP.');
    });
  });

  it('agrupa los filtros por tema y deja a la vista Pendientes, Departamento y Cargo', () => {
    const filtros = crearFiltrosGridTablaEmpleados().slice(1);
    expect(filtros.slice(0, 3).map(({ label }) => label)).toEqual([
      'Pendientes',
      'Departamento',
      'Cargo',
    ]);
    expect([...new Set(filtros.map(({ tema }) => tema))]).toEqual([
      'Trabajo',
      'Contrato',
      'Previsión',
      'Pago',
    ]);
  });

  it('el rango de sueldo no mezcla UF con pesos ni cuenta a quien no tiene sueldo', () => {
    const filtro = crearFiltrosGridTablaEmpleados().find(({ id }) => id === 'sueldoBase')!;
    const cumple = (sueldoBase: number, monedaContrato: string | null) =>
      filtro.predicate!({ sueldoBase, monedaContrato } as never, { from: '', to: '600000' });
    expect([cumple(600000, null), cumple(600001, 'CLP'), cumple(35, 'UF'), cumple(0, null)]).toEqual(
      [true, false, false, false],
    );
  });

  it('departamento y centro de costo son datos distintos en la lista, el filtro y el archivo', () => {
    const persona = {
      departamento: 'CC Norte',
      departamentoEmpresa: 'Operaciones',
    } as EmpleadoListado;
    const campos = (items: readonly { id: string; field?: unknown }[]) =>
      ['departamento', 'centroCosto'].map((id) => items.find((x) => x.id === id)?.field);

    expect(departamentoEnTexto(persona)).toBe('Operaciones');
    expect(departamentoEnTexto({ departamento: 'CC Norte' } as EmpleadoListado)).toBe(
      'Sin departamento',
    );
    expect(campos(crearColumnasGridTablaEmpleados())).toEqual([
      'departamentoEmpresa',
      'departamento',
    ]);
    expect(campos(crearFiltrosGridTablaEmpleados())).toEqual([
      'departamentoEmpresa',
      'departamento',
    ]);
    const [titulos, fila] = filasArchivoEmpleados([persona], ['departamento', 'centroCosto']);
    expect(fila[titulos.indexOf('Departamento')]).toBe('Operaciones');
    expect(fila[titulos.indexOf('Centro de costo')]).toBe('CC Norte');
  });

  it('el archivo conserva estado y departamento en su propia columna', () => {
    const empleado = {
      rut: '11.111.111-1',
      nombre: 'Ana Rojas',
      cargo: 'analista',
      departamento: 'CC Norte',
      departamentoEmpresa: 'Operaciones',
      fechaIngresoIso: '2024-05-01',
      estado: 'suspendido',
      estadoFicha: 'VALIDO',
      pasoAltaAvanzada: null,
      sueldoBase: 900000,
      monedaContrato: null,
      tipoContrato: 'Indefinido',
    } as unknown as EmpleadoListado;
    const visibles = ['nombre', 'cargo', 'fechaIngreso', 'avance', 'sueldoBase'];

    expect(filasArchivoEmpleados([empleado], visibles)).toEqual([
      [
        'RUT',
        'Trabajador',
        'Cargo',
        'Departamento',
        'Ingreso',
        'Estado',
        'Sueldo base',
        'Tipo de contrato',
      ],
      [
        '11.111.111-1',
        'Ana Rojas',
        'Analista',
        'Operaciones',
        '01-05-2024',
        'Suspendido',
        '$900.000',
        'Indefinido',
      ],
    ]);
    expect(filasArchivoEmpleados([], ['nombre'])).toEqual([['RUT', 'Trabajador', 'Estado']]);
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

  it('el ingreso se muestra como día-mes y se ordena y filtra por la fecha', () => {
    const columna = crearColumnasGridTablaEmpleados().find(({ id }) => id === 'fechaIngreso');
    const filtro = crearFiltrosGridTablaEmpleados().find(({ id }) => id === 'fechaIngreso');
    const empleado = mapPersonaFactorToEmpleado(
      { id_persona: 1, fingreso: '2024-05-01' } as Parameters<typeof mapPersonaFactorToEmpleado>[0],
      new Map(),
    );
    const valor = empleado[columna!.field!];

    expect(valor).toBe('2024-05-01');
    expect(columna?.format?.(valor, empleado, 0)).toBe('01-05-2024');
    expect(columna?.format?.(null, empleado, 0)).toBe('—');
    expect(filtro?.field).toBe('fechaIngresoIso');
  });

  it('una ficha completa sin validar se destaca y se puede filtrar', () => {
    const porValidar = {
      estado: 'activo',
      estadoFicha: 'INCOMPLETO',
      aptoParaRemuneraciones: false,
      pasoAltaAvanzada: null,
      completitud: { completa: true, participaEnNomina: true, bloquesPendientes: [] },
    } as unknown as EmpleadoListado;
    const conDatosPendientes = {
      ...porValidar,
      completitud: { ...porValidar.completitud!, completa: false },
    };
    const filtro = crearFiltrosGridTablaEmpleados().find(({ id }) => id === 'situacionFicha');

    expect(etiquetaAptitudListado(porValidar)).toBe('Por validar');
    expect(fichaPideAccion(porValidar)).toBe(true);
    expect(filtro?.predicate?.(porValidar, 'por_validar')).toBe(true);
    expect(filtro?.predicate?.(conDatosPendientes, 'por_validar')).toBe(false);
  });

  it('etiquetas y formato', () => {
    expect(etiquetaEstadoEmpleado('activo')).toBe('Activo');
    expect(crearAccionesMasivasEstadoEmpleado().length).toBeGreaterThan(3);
  });
});
