import { describe, expect, it } from 'vitest';

import { mapPersonaFactorToEmpleado } from '../mappers/empleado-listado.mapper';
import type { EmpleadoListado } from '../models/empleado-listado.model';
import { PAGINA_VACIA } from '../models/empleado-listado-pagina.model';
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
  rangosSugeridos,
  resumenParaGrilla,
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

  it('las opciones de cada filtro salen de las personas de la pestaña, en orden', () => {
    const opciones = { cargo: { 'Operario 10': 1, 'Operario 2': 0, Ágil: 3 } };
    const filtros = crearFiltrosGridTablaEmpleados({ opciones });
    const deFiltro = (id: string) => filtros.find((f) => f.id === id)?.options;
    expect(deFiltro('cargo')).toEqual(['Ágil', 'Operario 2', 'Operario 10']);
    expect(deFiltro('salud')).toEqual([]);
  });

  it('pide contar los rangos sugeridos, en el mismo orden en que se ofrecen', () => {
    const filtros = crearFiltrosGridTablaEmpleados();
    const rangos = rangosSugeridos(filtros);
    expect(Object.keys(rangos).sort()).toEqual(['fechaIngreso', 'sueldoBase']);
    expect(rangos['sueldoBase']).toHaveLength(
      filtros.find(({ id }) => id === 'sueldoBase')!.rangos!.length,
    );
  });

  it('una pestaña sin nadie no es lo mismo que un filtro sin nadie', () => {
    const pagina = {
      ...PAGINA_VACIA,
      vistas: { activos: 4, alta: 0, todos: 4 },
      sueldos: { CLP: 900000 },
    };
    expect(resumenParaGrilla(pagina, 'activos', false).sinFilas).toBe(false);
    expect(resumenParaGrilla(pagina, 'alta', true)).toMatchObject({
      sinFilas: true,
      actualizando: true,
      totales: { sueldoBase: '$900.000' },
    });
  });

  it('un enlace con filtro abre con ese filtro puesto', () => {
    const filtro = crearFiltrosGridTablaEmpleados({ filtroInicial: 'incompletas' }).find(
      (f) => f.id === 'situacionFicha',
    );
    expect(filtro?.initialValue).toEqual(['incompletas']);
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
    const filtro = crearFiltrosGridTablaEmpleados({ pendientes: { afp: 1, cuenta: 2 } }).find(
      ({ id }) => id === 'situacionFicha',
    )!;

    it('ofrece la situación de la ficha y los datos que faltan, primero el más repetido', () => {
      expect(filtro.options).toEqual([
        { value: 'incompletas', label: 'Con pendientes' },
        { value: 'por_validar', label: 'Por validar' },
        { value: 'aptas', label: 'Al día' },
        { value: 'cuenta', label: 'Falta la cuenta bancaria' },
        { value: 'afp', label: 'Falta la AFP' },
      ]);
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
    expect(totalSueldosListado({})).toBe('$0');
    expect(totalSueldosListado({ UF: 35.5, CLP: 1000000 })).toBe('$1.000.000 + UF 35,5');
  });

  it('cada vista cuenta a sus personas y un inactivo queda fuera de la nómina', () => {
    const persona = (estado: string, pasoAltaAvanzada: number | null = null) =>
      ({ estado, pasoAltaAvanzada, estadoFicha: 'VALIDO', aptoParaRemuneraciones: true }) as never;
    const personas = [persona('activo'), persona('inactivo'), persona('borrador', 2)];

    const cantidades = vistasConCantidad({ activos: 1, alta: 1, todos: 3 });
    expect(cantidades.map(({ count }) => count)).toEqual([1, 1, 3]);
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

  it('una ficha completa sin validar se destaca', () => {
    const porValidar = {
      estado: 'activo',
      estadoFicha: 'INCOMPLETO',
      aptoParaRemuneraciones: false,
      pasoAltaAvanzada: null,
      completitud: { completa: true, participaEnNomina: true, bloquesPendientes: [] },
    } as unknown as EmpleadoListado;

    expect(etiquetaAptitudListado(porValidar)).toBe('Por validar');
    expect(fichaPideAccion(porValidar)).toBe(true);
  });

  it('etiquetas y formato', () => {
    expect(etiquetaEstadoEmpleado('activo')).toBe('Activo');
    expect(crearAccionesMasivasEstadoEmpleado().length).toBeGreaterThan(3);
  });
});
