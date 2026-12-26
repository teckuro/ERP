import { describe, expect, it, vi } from 'vitest';

import {
  ACCION_GRILLA,
  analizarFilas,
  casoSinDatos,
  claveRango,
  type Coincide,
  coincideMultiple,
  coincideRangoNumerico,
  conElegidas,
  contarOpciones,
  cuantasCaben,
  errorDeRango,
  etiquetasPuestas,
  filtroAQuitar,
  vuelvenAlQuitar,
  filtroPuesto,
  opcionesDe,
  opcionesOrden,
  recordar,
  type SituacionVacia,
  textoFiltro,
  type ValoresFiltro,
} from './data-grid-filtros.rules';
import type { DataGridFilter } from './data-grid.types';

interface Fila {
  cargo: string;
  depto: string;
  sueldo: number | null;
  faltan: string[];
}

const fila = (
  cargo: string,
  depto: string,
  sueldo: number | null,
  faltan: string[] = [],
): Fila => ({
  cargo,
  depto,
  sueldo,
  faltan,
});
const filas = [
  fila('Bodeguera', 'Logística', 600000, ['AFP', 'Banco']),
  fila('Bodeguero', 'Logística', 700000),
  fila('Contadora', 'Finanzas', 1500000, ['Banco']),
  fila('Contadora', 'Finanzas', null),
  fila('Chofer', 'Logística', 800000),
];
const cargo: DataGridFilter<Fila> = {
  id: 'cargo',
  label: 'Cargo',
  field: 'cargo',
  type: 'multiple',
};
const depto: DataGridFilter<Fila> = {
  id: 'depto',
  label: 'Área',
  field: 'depto',
  type: 'multiple',
};
const sueldo: DataGridFilter<Fila> = {
  id: 'sueldo',
  label: 'Sueldo base',
  field: 'sueldo',
  type: 'number-range',
  rangos: [
    { label: 'Hasta $700.000', to: '700000' },
    { label: 'Más', from: '700001' },
  ],
};
const faltan: DataGridFilter<Fila> = {
  id: 'faltan',
  label: 'Falta',
  field: 'faltan',
  type: 'multiple',
};
const coincide: Coincide<Fila> = (row, f, valor) =>
  f.type === 'number-range'
    ? coincideRangoNumerico(row[f.field], valor)
    : coincideMultiple(row, f, valor);
const analizar = (valores: ValoresFiltro, fijos: DataGridFilter<Fila>[] = []) =>
  analizarFilas(filas, fijos, [cargo, depto, sueldo, faltan], valores, coincide);
const contar = (f: DataGridFilter<Fila>, valores: ValoresFiltro) =>
  Object.fromEntries(contarOpciones(f, opcionesDe(f, filas), analizar(valores), coincide));

describe('cantidades por opción', () => {
  it('cuenta con los demás filtros puestos, sin contar el propio', () => {
    const valores = { cargo: ['Bodeguera'], depto: ['Logística'] };
    expect(analizar(valores).visibles).toEqual([filas[0]]);
    expect(contar(cargo, valores)).toEqual({ Bodeguera: 1, Bodeguero: 1, Chofer: 1 });
    expect(contar(depto, valores)).toEqual({ Logística: 1 });
  });

  it('una fila con varios datos suma en cada uno', () => {
    expect(contar(faltan, {})).toEqual({ AFP: 1, Banco: 2 });
  });

  it('cuenta los rangos sugeridos y deja fuera los montos vacíos', () => {
    expect(contar(sueldo, {})).toEqual({ [claveRango(0)]: 2, [claveRango(1)]: 2 });
  });

  it('respeta el predicado propio del filtro', () => {
    const conPredicado: DataGridFilter<Fila> = {
      ...cargo,
      options: ['Bodeg', 'Conta'],
      predicate: (row, valor) => (valor as string[]).some((v) => row.cargo.startsWith(v)),
    };
    const usar: Coincide<Fila> = (row, f, valor) => f.predicate!(row, valor);
    const analisis = analizarFilas(filas, [], [conPredicado], {}, usar);
    const cuentas = contarOpciones(conPredicado, opcionesDe(conPredicado, filas), analisis, usar);
    expect(Object.fromEntries(cuentas)).toEqual({ Bodeg: 2, Conta: 2 });
  });

  it('la búsqueda y la pestaña valen siempre; sin filas no falla', () => {
    const analisis = analizar({ depto: ['Finanzas'], cargo: ['Chofer'] }, [depto]);
    expect(analisis.sinFiltros).toBe(2);
    expect(analizarFilas([], [], [cargo], { cargo: ['X'] }, coincide).visibles).toEqual([]);
  });
});

describe('opciones elegidas que ya no están en las filas', () => {
  it('se agregan al principio, sin repetir las que sí están', () => {
    const opciones = [{ value: 'a', label: 'A' }];
    expect(conElegidas(opciones, ['a', 'z']).map((o) => o.value)).toEqual(['z', 'a']);
    expect(conElegidas(opciones, ['z'], () => 'Falta la zeta')[0].label).toBe('Falta la zeta');
  });
});

describe('qué filtro quitar', () => {
  it('propone el que devuelve más filas', () => {
    const analisis = analizar({ cargo: ['Contadora'], depto: ['Logística'] });
    expect(analisis.visibles).toEqual([]);
    expect(filtroAQuitar(vuelvenAlQuitar(analisis))).toEqual({ id: 'cargo', vuelven: 3 });
  });

  it('nada si quitar uno solo no alcanza', () => {
    const analisis = analizar({ cargo: ['X'], depto: ['Y'] });
    expect(filtroAQuitar(vuelvenAlQuitar(analisis))).toBeNull();
    expect(analisis.sinFiltros).toBe(5);
  });
});

describe('valores y rangos', () => {
  it('distingue un valor puesto de uno vacío', () => {
    expect([[], '', ' ', {}, undefined].some(filtroPuesto)).toBe(false);
    expect([['a'], 'a', { to: '1' }].every(filtroPuesto)).toBe(true);
  });

  it('acepta un valor suelto guardado antes de que el filtro fuera múltiple', () => {
    expect(coincideMultiple(filas[0], cargo, 'Bodeguera')).toBe(true);
  });

  it('compara montos con sus bordes, y el cero cuenta', () => {
    expect(coincideRangoNumerico(600000, { from: '600000', to: '600000' })).toBe(true);
    expect(coincideRangoNumerico(0, { to: '10' })).toBe(true);
    expect(coincideRangoNumerico(null, { to: '10' })).toBe(false);
  });

  it('avisa de un rango al revés, comparando montos como números', () => {
    expect(errorDeRango(sueldo, { from: '900000', to: '1000000' })).toBe('');
    expect(errorDeRango(sueldo, { from: '2', to: '1' })).toContain('monto');
    const ingreso: DataGridFilter<Fila> = { ...sueldo, type: 'date-range' };
    expect(errorDeRango(ingreso, { from: '2026-02-01', to: '2026-01-01' })).toContain('fecha');
    expect(errorDeRango(ingreso, { from: '2026-02-01' })).toBe('');
  });
});

describe('etiquetas', () => {
  it('escribe opciones, montos y fechas', () => {
    const opciones = [{ value: '1', label: 'Bodeguera' }];
    expect(textoFiltro(cargo, ['1'], opciones)).toBe('Bodeguera');
    expect(textoFiltro(cargo, ['1', '2', '3'], opciones)).toBe('Bodeguera +2');
    expect(textoFiltro(cargo, ['1', '2', '3'], opciones, false)).toBe('Bodeguera y 2 más');
    expect(textoFiltro(sueldo, { from: '600000', to: '1500000' }, [])).toBe(
      '$600.000 a $1.500.000',
    );
    expect(textoFiltro({ ...sueldo, formato: 'numero' }, { to: '45' }, [])).toBe('hasta 45');
    const ingreso: DataGridFilter<Fila> = { ...sueldo, type: 'date-range' };
    expect(textoFiltro(ingreso, { from: '2015-01-31' }, [])).toBe('desde 31-01-2015');
  });

  it('van en el orden en que se pusieron', () => {
    const valores = { depto: ['Finanzas'], cargo: ['Chofer'], sueldo: {} };
    const puestas = etiquetasPuestas([cargo, depto, sueldo], valores, new Map());
    expect(puestas.map((e) => e.id)).toEqual(['depto', 'cargo']);
  });

  it('las que no caben dejan lugar para «+N más»', () => {
    expect(cuantasCaben([100, 100, 100], 312, 6, 78)).toBe(3);
    expect(cuantasCaben([100, 100, 100], 311, 6, 78)).toBe(2);
    expect(cuantasCaben([500, 100], 300, 6, 78)).toBe(1);
  });
});

describe('opciones de orden', () => {
  const columnas = [
    { id: 'cargo', header: 'Cargo', field: 'cargo' as const },
    { id: 'sueldo', header: 'Sueldo', field: 'sueldo' as const },
  ];
  it('ofrece montos en los dos sentidos y textos de la A a la Z', () => {
    const opciones = opcionesOrden(columnas, filas[0], { columnId: '', direction: 'asc' });
    expect(opciones.map((o) => o.label)).toEqual([
      'Cargo',
      'Sueldo, mayor primero',
      'Sueldo, menor primero',
    ]);
  });
  it('muestra el orden al revés si es el que está puesto', () => {
    const opciones = opcionesOrden<Fila>(columnas, undefined, {
      columnId: 'cargo',
      direction: 'desc',
    });
    expect(opciones[1]).toMatchObject({ direction: 'desc', label: 'Cargo, de la Z a la A' });
  });
});

describe('recuadro sin datos', () => {
  const base: SituacionVacia = {
    nombre: { uno: 'persona', varios: 'personas', ninguno: 'Nadie' },
    error: '',
    busqueda: '',
    puestos: [],
    quitar: null,
    sinFiltros: 0,
    propio: null,
    inicial: { titulo: 'Aún no hay empleados', texto: '' },
    sinFilas: false,
  };
  const puestos = [
    { id: 'cargo', label: 'Cargo', valor: 'Chofer' },
    { id: 'depto', label: 'Área', valor: 'Calidad' },
  ];
  const leer = (s: Partial<SituacionVacia>) => {
    const caso = casoSinDatos({ ...base, ...s });
    const texto = typeof caso.texto === 'string' ? [caso.texto] : caso.texto;
    return {
      titulo: caso.titulo,
      texto: texto.map((p) => (typeof p === 'string' ? p : p.fuerte)).join(''),
      accion: caso.accion,
    };
  };

  it('error: ofrece reintentar aunque haya caso propio', () => {
    const caso = leer({ error: 'Sin conexión.', busqueda: 'ana', propio: base.inicial });
    expect(caso.texto).toBe('Sin conexión. Su búsqueda y sus filtros se conservan.');
    expect(caso.accion?.label).toBe('Reintentar');
  });

  it('caso propio y vacío inicial van antes que búsqueda y filtros', () => {
    const propio = { titulo: 'Nadie en alta', texto: '' };
    expect(leer({ propio, sinFilas: true }).titulo).toBe('Nadie en alta');
    expect(leer({ sinFilas: true, busqueda: 'x' }).titulo).toBe('Aún no hay empleados');
  });

  it('búsqueda: borrar, o quitar los filtros si la ocultan', () => {
    expect(leer({ busqueda: 'zz' })).toMatchObject({
      titulo: 'Nadie coincide con «zz»',
      accion: { id: ACCION_GRILLA.borrarBusqueda },
    });
    const oculta = leer({ busqueda: 'ana', puestos, sinFiltros: 1 });
    expect(oculta.texto).toBe('Los filtros puestos ocultan 1 persona que sí coincide.');
    expect(oculta.accion?.id).toBe(ACCION_GRILLA.quitarFiltros);
  });

  it('filtros: propone uno, o todos si uno no alcanza', () => {
    const uno = leer({ puestos, quitar: { id: 'depto', vuelven: 1208 }, sinFiltros: 3000 });
    expect(uno.titulo).toBe('Nadie cumple los 2 filtros a la vez');
    expect(uno.texto).toBe('Si quita Área: Calidad, vuelven 1.208 personas.');
    expect(uno.accion?.label).toBe('Quitar Área');
    const todos = leer({ puestos, sinFiltros: 1 });
    expect(todos.texto).toBe('Quitar solo uno no alcanza. Sin filtros vuelve 1 persona.');
    expect(todos.accion?.id).toBe(ACCION_GRILLA.quitarFiltros);
  });

  it('modo servidor: no promete cantidades', () => {
    const caso = leer({ puestos, sinFiltros: null });
    expect(caso.texto).not.toMatch(/\d/);
    expect(caso.accion?.id).toBe(ACCION_GRILLA.quitarFiltros);
  });
});

describe('recordar', () => {
  it('calcula de nuevo solo si cambia una entrada', () => {
    const calcular = vi.fn(() => ({}));
    const memo = recordar<object>();
    const primero = memo([1, filas], calcular);
    expect(memo([1, filas], calcular)).toBe(primero);
    memo([2, filas], calcular);
    expect(calcular).toHaveBeenCalledTimes(2);
  });
});
