import type {
  DataGridCasoVacio,
  DataGridColumn,
  DataGridDateRangeValue,
  DataGridFilter,
  DataGridFilterValue,
  DataGridSortDirection,
  DataGridSustantivo,
} from './data-grid.types';

export type ValoresFiltro = Record<string, DataGridFilterValue>;
export type Coincide<T> = (
  row: T,
  filter: DataGridFilter<T>,
  valor: DataGridFilterValue,
) => boolean;

export interface OpcionFiltro {
  value: string;
  label: string;
}

/** Guarda el último resultado mientras no cambie ninguna de sus entradas. */
export function recordar<V>(): (clave: readonly unknown[], calcular: () => V) => V {
  let anterior: readonly unknown[] | null = null;
  let valor: V;
  return (clave, calcular) => {
    if (
      !anterior ||
      anterior.length !== clave.length ||
      clave.some((dato, i) => !Object.is(dato, anterior![i]))
    ) {
      valor = calcular();
      anterior = clave;
    }
    return valor;
  };
}

export function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');
}

export function miles(numero: number | string): string {
  return String(numero).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export function cantidadDe(total: number, nombre: DataGridSustantivo): string {
  return `${miles(total)} ${total === 1 ? nombre.uno : nombre.varios}`;
}

// ---------------------------------------------------------------------------
// Valores
// ---------------------------------------------------------------------------

export function esBusqueda<T>(filter: DataGridFilter<T>): boolean {
  return (filter.type ?? 'text') === 'text' && !filter.options?.length;
}

export function esRango<T>(filter: DataGridFilter<T>): boolean {
  return filter.type === 'date-range' || filter.type === 'number-range';
}

/** Un valor suelto cuenta como lista de uno: así sirve lo guardado antes de ser múltiple. */
export function comoLista(valor: DataGridFilterValue | undefined): string[] {
  if (Array.isArray(valor)) return valor;
  return typeof valor === 'string' && valor.trim() ? [valor] : [];
}

export function comoRango(valor: DataGridFilterValue | undefined): DataGridDateRangeValue {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor) ? valor : {};
}

export function filtroPuesto(valor: DataGridFilterValue | undefined): boolean {
  if (typeof valor === 'string') return valor.trim().length > 0;
  if (Array.isArray(valor)) return valor.length > 0;
  return !!(valor?.from?.trim() || valor?.to?.trim());
}

/** Un rango al revés se avisa y no se aplica. */
export function errorDeRango<T>(filter: DataGridFilter<T>, valor: DataGridDateRangeValue): string {
  if (!valor.from || !valor.to) return '';
  if (filter.type === 'number-range') {
    if (Number(valor.from) <= Number(valor.to)) return '';
    return filter.formato === 'numero'
      ? 'El número «Desde» es mayor que «Hasta».'
      : 'El monto «Desde» es mayor que «Hasta».';
  }
  return valor.from > valor.to ? 'La fecha «Desde» es posterior a «Hasta».' : '';
}

export function coincideRangoNumerico(dato: unknown, valor: DataGridFilterValue): boolean {
  if (dato === null || dato === undefined || dato === '') return false;
  const numero = Number(dato);
  const { from, to } = comoRango(valor);
  if (Number.isNaN(numero)) return false;
  return (!from || numero >= Number(from)) && (!to || numero <= Number(to));
}

/** Datos de la fila en ese filtro. Una columna puede traer varios (los pendientes de una ficha). */
function datosDe<T>(row: T, filter: DataGridFilter<T>): string[] {
  const dato = row[filter.field] as unknown;
  return Array.isArray(dato) ? dato.map(String) : [String(dato ?? '')];
}

export function coincideMultiple<T>(
  row: T,
  filter: DataGridFilter<T>,
  valor: DataGridFilterValue,
): boolean {
  const elegidos = comoLista(valor);
  return datosDe(row, filter).some((dato) => elegidos.includes(dato));
}

// ---------------------------------------------------------------------------
// Cantidades
// ---------------------------------------------------------------------------

/** Las filas de la pantalla, separadas en una sola pasada según qué filtro las deja fuera. */
export interface AnalisisFilas<T> {
  /** Cumplen todo. */
  readonly visibles: T[];
  /** Quedan fuera solo por ese filtro: vuelven si se quita. */
  readonly fueraSoloPor: ReadonlyMap<string, T[]>;
  /** Cuántas cumplen la búsqueda y la pestaña, sin ningún filtro del panel. */
  readonly sinFiltros: number;
}

export function analizarFilas<T>(
  rows: readonly T[],
  fijos: readonly DataGridFilter<T>[],
  delPanel: readonly DataGridFilter<T>[],
  valores: ValoresFiltro,
  coincide: Coincide<T>,
): AnalisisFilas<T> {
  const fijosPuestos = fijos.filter((f) => filtroPuesto(valores[f.id]));
  const puestos = delPanel.filter((f) => filtroPuesto(valores[f.id]));
  const visibles: T[] = [];
  const fueraSoloPor = new Map<string, T[]>(puestos.map((f) => [f.id, []]));
  let sinFiltros = 0;

  for (const row of rows) {
    if (!fijosPuestos.every((f) => coincide(row, f, valores[f.id]))) continue;
    sinFiltros++;
    let falla: string | null = null;
    let fallas = 0;
    for (const f of puestos) {
      if (coincide(row, f, valores[f.id])) continue;
      falla = f.id;
      if (++fallas > 1) break;
    }
    if (fallas === 0) visibles.push(row);
    else if (fallas === 1) fueraSoloPor.get(falla!)!.push(row);
  }
  return { visibles, fueraSoloPor, sinFiltros };
}

export function opcionesDe<T>(
  filter: DataGridFilter<T>,
  rows: readonly T[],
): readonly OpcionFiltro[] {
  if (filter.options) {
    return filter.options.map((o) => (typeof o === 'string' ? { value: o, label: o } : o));
  }
  if (filter.type !== 'multiple' && filter.type !== 'select') return [];
  const datos = new Set<string>();
  for (const row of rows) for (const dato of datosDe(row, filter)) if (dato) datos.add(dato);
  const orden = new Intl.Collator('es', { numeric: true, sensitivity: 'base' });
  return [...datos].sort(orden.compare).map((dato) => ({ value: dato, label: dato }));
}

/** Lo elegido que ya no traen las filas (cambió la pestaña) sigue a la vista para poder quitarlo. */
export function conElegidas(
  opciones: readonly OpcionFiltro[],
  elegidas: readonly string[],
  nombre: (valor: string) => string = (valor) => valor,
): readonly OpcionFiltro[] {
  const faltan = elegidas.filter((valor) => !opciones.some((o) => o.value === valor));
  return [...faltan.map((valor) => ({ value: valor, label: nombre(valor) })), ...opciones];
}

/** Clave de un rango sugerido en las cantidades. */
export const claveRango = (indice: number): string => `rango-${indice}`;

/** Cuántas filas trae cada opción, contando los demás filtros puestos. */
export function contarOpciones<T>(
  filter: DataGridFilter<T>,
  opciones: readonly OpcionFiltro[],
  analisis: AnalisisFilas<T>,
  coincide: Coincide<T>,
): ReadonlyMap<string, number> {
  const cuentas = new Map<string, number>();
  const sumar = (clave: string) => cuentas.set(clave, (cuentas.get(clave) ?? 0) + 1);
  const rangos = esRango(filter) ? (filter.rangos ?? []) : [];

  for (const grupo of [analisis.visibles, analisis.fueraSoloPor.get(filter.id) ?? []]) {
    for (const row of grupo) {
      if (rangos.length) {
        rangos.forEach((rango, i) => {
          if (coincide(row, filter, { from: rango.from, to: rango.to })) sumar(claveRango(i));
        });
      } else if (filter.predicate) {
        for (const { value } of opciones) {
          if (coincide(row, filter, filter.type === 'multiple' ? [value] : value)) sumar(value);
        }
      } else {
        new Set(datosDe(row, filter)).forEach(sumar);
      }
    }
  }
  return cuentas;
}

/** Cuántas filas vuelven al quitar cada filtro. */
export function vuelvenAlQuitar<T>(analisis: AnalisisFilas<T>): Record<string, number> {
  return Object.fromEntries([...analisis.fueraSoloPor].map(([id, filas]) => [id, filas.length]));
}

/** El filtro que devuelve más filas al quitarlo; `null` si quitar uno solo no alcanza. */
export function filtroAQuitar(
  vuelvenPorFiltro: Readonly<Record<string, number>>,
): { id: string; vuelven: number } | null {
  let mejor: { id: string; vuelven: number } | null = null;
  for (const [id, vuelven] of Object.entries(vuelvenPorFiltro)) {
    if (vuelven > (mejor?.vuelven ?? 0)) mejor = { id, vuelven };
  }
  return mejor;
}

// ---------------------------------------------------------------------------
// Textos
// ---------------------------------------------------------------------------

export interface EtiquetaFiltro {
  id: string;
  label: string;
  valor: string;
}

const fechaCorta = (iso: string): string => iso.slice(0, 10).split('-').reverse().join('-');

/** «Bodeguera +2» en una etiqueta; «Bodeguera y 2 más» en la lista del panel. */
export function textoFiltro<T>(
  filter: DataGridFilter<T>,
  valor: DataGridFilterValue | undefined,
  opciones: readonly OpcionFiltro[],
  corto = true,
): string {
  if (esRango(filter)) {
    const { from, to } = comoRango(valor);
    const escribir = (dato: string) =>
      filter.type === 'date-range'
        ? fechaCorta(dato)
        : `${filter.formato === 'numero' ? '' : '$'}${miles(dato)}`;
    if (from && to) return `${escribir(from)} a ${escribir(to)}`;
    return from ? `desde ${escribir(from)}` : to ? `hasta ${escribir(to)}` : '';
  }
  const [primero, ...resto] = comoLista(valor);
  if (!primero) return '';
  if (filter.type === 'date') return fechaCorta(primero);
  const nombre = opciones.find((o) => o.value === primero)?.label ?? filter.nombreOpcion?.(primero) ?? primero;
  if (!resto.length) return nombre;
  return corto ? `${nombre} +${resto.length}` : `${nombre} y ${resto.length} más`;
}

/** Una etiqueta por filtro puesto, en el orden en que se pusieron. */
export function etiquetasPuestas<T>(
  filtros: readonly DataGridFilter<T>[],
  valores: ValoresFiltro,
  opciones: ReadonlyMap<string, readonly OpcionFiltro[]>,
): EtiquetaFiltro[] {
  const orden = Object.keys(valores);
  return filtros
    .filter((f) => filtroPuesto(valores[f.id]))
    .sort((a, b) => orden.indexOf(a.id) - orden.indexOf(b.id))
    .map((f) => ({
      id: f.id,
      label: f.label,
      valor: textoFiltro(f, valores[f.id], opciones.get(f.id) ?? []),
    }));
}

/** Cuántas etiquetas caben en la línea. Si sobran, deja lugar para «+N más». Siempre queda una. */
export function cuantasCaben(
  anchos: readonly number[],
  disponible: number,
  espacio: number,
  anchoResto: number,
): number {
  const total = anchos.reduce((suma, ancho) => suma + ancho + espacio, -espacio);
  if (total <= disponible) return anchos.length;
  let usado = 0;
  let caben = 0;
  while (caben < anchos.length && usado + anchos[caben] + espacio + anchoResto <= disponible) {
    usado += anchos[caben++] + espacio;
  }
  return Math.max(1, caben);
}

export interface OpcionOrden {
  columnId: string;
  direction: DataGridSortDirection;
  label: string;
}

/** Montos y fechas se ofrecen en los dos sentidos; los textos, de la A a la Z. */
export function opcionesOrden<T>(
  columnas: readonly DataGridColumn<T>[],
  muestra: T | undefined,
  actual: { columnId: string; direction: DataGridSortDirection },
): OpcionOrden[] {
  return columnas.flatMap((columna): OpcionOrden[] => {
    const dato = columna.field ? muestra?.[columna.field] : undefined;
    const tipo = columna.type ?? (typeof dato === 'number' ? 'number' : 'text');
    const opcion = (direction: DataGridSortDirection, detalle: string): OpcionOrden => ({
      columnId: columna.id,
      direction,
      label: `${columna.header}${detalle}`,
    });
    if (tipo === 'number') {
      return [opcion('desc', ', mayor primero'), opcion('asc', ', menor primero')];
    }
    if (tipo === 'date') {
      return [opcion('desc', ', más reciente primero'), opcion('asc', ', más antiguo primero')];
    }
    const alReves = actual.columnId === columna.id && actual.direction === 'desc';
    return alReves ? [opcion('asc', ''), opcion('desc', ', de la Z a la A')] : [opcion('asc', '')];
  });
}

// ---------------------------------------------------------------------------
// Sin datos
// ---------------------------------------------------------------------------

/** Acciones del recuadro que resuelve la propia grilla. */
export const ACCION_GRILLA = {
  reintentar: 'grilla:reintentar',
  borrarBusqueda: 'grilla:borrar-busqueda',
  quitarFiltro: 'grilla:quitar-filtro',
  quitarFiltros: 'grilla:quitar-filtros',
} as const;

export interface SituacionVacia {
  nombre: DataGridSustantivo;
  error: string;
  busqueda: string;
  /** Filtros puestos del panel, con su texto completo. */
  puestos: readonly EtiquetaFiltro[];
  /** `null` en modo servidor: no se proponen filtros ni cantidades. */
  quitar: { id: string; vuelven: number } | null;
  sinFiltros: number | null;
  /** Caso que entrega la pantalla para esta situación, si lo hay. */
  propio: DataGridCasoVacio | null;
  inicial: DataGridCasoVacio;
  /** No hay ninguna fila, con o sin filtros. */
  sinFilas: boolean;
}

export function casoSinDatos(s: SituacionVacia): DataGridCasoVacio {
  const n = s.puestos.length;
  const vuelven = (total: number) => [
    total === 1 ? 'vuelve ' : 'vuelven ',
    { fuerte: cantidadDe(total, s.nombre) },
    '.',
  ];

  if (s.error) {
    const conserva = n || s.busqueda ? ' Su búsqueda y sus filtros se conservan.' : '';
    return {
      icono: 'error',
      tono: 'aviso',
      titulo: 'No se pudo cargar la lista',
      texto: s.error + conserva,
      accion: { id: ACCION_GRILLA.reintentar, label: 'Reintentar' },
    };
  }
  if (s.propio) return s.propio;
  if (s.sinFilas) return s.inicial;

  if (s.busqueda) {
    const titulo = `${s.nombre.ninguno} coincide con «${s.busqueda}»`;
    if (n && s.sinFiltros) {
      const una = s.sinFiltros === 1;
      return {
        icono: 'busqueda',
        titulo,
        texto: [
          'Los filtros puestos ocultan ',
          { fuerte: cantidadDe(s.sinFiltros, s.nombre) },
          una ? ' que sí coincide.' : ' que sí coinciden.',
        ],
        accion: { id: ACCION_GRILLA.quitarFiltros, label: 'Quitar los filtros' },
      };
    }
    return {
      icono: 'busqueda',
      titulo,
      texto: 'Revise si está bien escrito.',
      accion: { id: ACCION_GRILLA.borrarBusqueda, label: 'Borrar la búsqueda' },
    };
  }

  if (n) {
    const titulo =
      n === 1
        ? `${s.nombre.ninguno} cumple este filtro`
        : `${s.nombre.ninguno} cumple los ${n} filtros a la vez`;
    const filtro = s.puestos.find((p) => p.id === s.quitar?.id);
    if (s.quitar && filtro) {
      return {
        icono: 'filtros',
        titulo,
        texto: [
          'Si quita ',
          { fuerte: `${filtro.label}: ${filtro.valor}` },
          ', ',
          ...vuelven(s.quitar.vuelven),
        ],
        accion: { id: ACCION_GRILLA.quitarFiltro, label: `Quitar ${filtro.label}` },
      };
    }
    return {
      icono: 'filtros',
      titulo,
      texto: s.sinFiltros
        ? ['Quitar solo uno no alcanza. Sin filtros ', ...vuelven(s.sinFiltros)]
        : 'Pruebe con otros filtros o quítelos todos.',
      accion: {
        id: ACCION_GRILLA.quitarFiltros,
        label: n === 1 ? 'Quitar el filtro' : 'Quitar todos los filtros',
      },
    };
  }

  // Sin búsqueda ni filtros, solo la pestaña pudo dejar la lista vacía.
  return {
    icono: 'vacio',
    titulo: `${s.nombre.ninguno} en esta vista`,
    texto: `Elija otra pestaña para ver ${s.nombre.varios}.`,
  };
}
