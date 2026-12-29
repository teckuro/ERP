import type { DataGridColumn, DataGridFilter } from '../../../shared/components/ui/data-grid';
import { contieneBusqueda, textoBusqueda } from '../../../shared/dominio/busqueda';
import { formatearFecha } from '../../../shared/dominio/fecha';
import { formatearClp } from '../../../shared/dominio/moneda';
import { diasTexto } from '../../vacaciones/presenters/vacaciones-vista.presenter';
import type { FilaReporte, IdReporte, ReporteCatalogo } from '../models/reportes.model';

type Columna = DataGridColumn<FilaReporte>;
type Numerico =
  | 'trabajadores'
  | 'haberes'
  | 'descuentos'
  | 'aportes'
  | 'costo'
  | 'promedio'
  | 'liquido'
  | 'anterior'
  | 'actual'
  | 'diferencia'
  | 'dias'
  | 'corridos'
  | 'valor';

const PORCENTAJE = new Intl.NumberFormat('es-CL', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  signDisplay: 'exceptZero',
});

const conSigno = (monto: number): string => `${monto > 0 ? '+' : ''}${formatearClp(monto)}`;
const monto = (valor: unknown): string => (typeof valor === 'number' ? formatearClp(valor) : '—');

export const sumar = (filas: readonly FilaReporte[], campo: Numerico): number =>
  filas.reduce(
    (total, fila) => total + (fila.sinSaldo || fila.valor === null ? 0 : (fila[campo] ?? 0)),
    0,
  );

const nombre = (header: string, minWidth = '210px'): Columna => ({
  id: 'nombre',
  header,
  field: 'nombre',
  minWidth,
  hideable: false,
  priorityResponsive: 'primary',
});

function numero(
  id: Numerico,
  header: string,
  width: string,
  extra: Partial<Columna> = {},
): Columna {
  return {
    id,
    header,
    field: id,
    type: 'number',
    align: 'right',
    width,
    priorityResponsive: 'tertiary',
    ...extra,
  };
}

function dinero(
  id: Numerico,
  header: string,
  width = '140px',
  extra: Partial<Columna> = {},
): Columna {
  return numero(id, header, width, {
    format: monto,
    total: (filas) => formatearClp(sumar(filas, id)),
    ...extra,
  });
}

const PRINCIPAL: Partial<Columna> = { destacada: true, priorityResponsive: 'secondary' };

const fecha = (id: 'desde' | 'hasta', header: string): Columna => ({
  id,
  header,
  field: id,
  width: '130px',
  format: (valor) => formatearFecha(String(valor)),
  priorityResponsive: 'secondary',
});

export const COLUMNAS_REPORTE: Readonly<Record<IdReporte, Columna[]>> = {
  'costo-departamento': [
    nombre('Centro de costo', '200px'),
    numero('trabajadores', 'Trabajadores', '132px', {
      total: (filas) => String(sumar(filas, 'trabajadores')),
    }),
    dinero('haberes', 'Haberes'),
    dinero('aportes', 'Aportes empresa', '160px'),
    dinero('promedio', 'Promedio por persona', '182px', { total: undefined }),
    dinero('costo', 'Costo total', '146px', PRINCIPAL),
  ],
  remuneraciones: [
    nombre('Trabajador'),
    dinero('haberes', 'Haberes'),
    dinero('descuentos', 'Descuentos'),
    dinero('aportes', 'Aportes empresa', '160px'),
    dinero('costo', 'Costo empresa', '150px'),
    dinero('liquido', 'Líquido', '140px', PRINCIPAL),
  ],
  cambios: [
    nombre('Trabajador'),
    dinero('anterior', 'Mes anterior', '146px'),
    dinero('actual', 'Este mes', '150px', {
      format: (valor) => (typeof valor === 'number' ? formatearClp(valor) : 'Sin liquidación'),
      priorityResponsive: 'secondary',
    }),
    {
      id: 'variacion',
      header: 'Variación %',
      field: 'variacion',
      type: 'number',
      align: 'right',
      width: '124px',
      format: (valor, fila) =>
        typeof valor === 'number'
          ? `${PORCENTAJE.format(valor)} %`
          : fila.anterior === null
            ? 'Nuevo'
            : '—',
      priorityResponsive: 'tertiary',
    },
    dinero('diferencia', 'Diferencia', '140px', {
      ...PRINCIPAL,
      format: (valor) => conSigno(Number(valor)),
      total: (filas) => conSigno(sumar(filas, 'diferencia')),
    }),
  ],
  vacaciones: [
    nombre('Trabajador'),
    numero('dias', 'Días hábiles', '140px', {
      ayuda: 'Incluye los ya aprobados que aún no se toman.',
      format: (valor) => diasTexto(Number(valor)),
      total: (filas) => diasTexto(sumar(filas, 'dias')),
    }),
    numero('corridos', 'Días corridos', '142px', {
      format: (valor) => diasTexto(Number(valor)),
      total: (filas) => diasTexto(sumar(filas, 'corridos')),
    }),
    dinero('valor', 'Valor estimado', '170px', {
      ...PRINCIPAL,
      ayuda: 'Sueldo base dividido por 30. No incluye comisiones ni gratificación.',
    }),
  ],
  ausencias: [
    nombre('Trabajador'),
    {
      id: 'motivo',
      header: 'Motivo',
      field: 'motivo',
      width: '170px',
      sinTituloEnMovil: true,
      priorityResponsive: 'secondary',
    },
    fecha('desde', 'Desde'),
    fecha('hasta', 'Hasta'),
    numero('corridos', 'Días corridos', '142px', {
      total: (filas) => String(sumar(filas, 'corridos')),
    }),
  ],
};

export const COLUMNAS_CATALOGO: DataGridColumn<ReporteCatalogo>[] = [
  {
    id: 'nombre',
    header: 'Reporte',
    field: 'nombre',
    minWidth: '210px',
    hideable: false,
    priorityResponsive: 'primary',
  },
  {
    id: 'descripcion',
    header: 'Qué muestra',
    field: 'descripcion',
    minWidth: '230px',
    // En tableta la explicación baja a dos líneas en vez de cortarse.
    cellClass: '[&_.truncate]:whitespace-normal',
    sinTituloEnMovil: true,
    priorityResponsive: 'secondary',
  },
  {
    id: 'mensual',
    header: 'Período',
    field: 'mensual',
    width: '130px',
    format: (valor) => (valor ? 'Cada mes' : 'A la fecha'),
    priorityResponsive: 'secondary',
  },
  {
    id: 'acciones',
    header: 'Acciones',
    width: '96px',
    align: 'center',
    sortable: false,
    hideable: false,
    priorityResponsive: 'secondary',
  },
];

export function filtrosReporte(
  reporte: IdReporte,
  filas: readonly FilaReporte[],
  departamento: string,
): DataGridFilter<FilaReporte>[] {
  if (reporte === 'costo-departamento') return [];
  const areas = new Set(filas.flatMap((f) => (f.area ? [f.area] : [])));
  if (departamento) areas.add(departamento);
  const filtros: DataGridFilter<FilaReporte>[] = [
    {
      id: 'busqueda',
      label: 'Buscar trabajador',
      field: 'nombre',
      type: 'text',
      placeholder: 'Nombre',
      predicate: (fila, valor) =>
        contieneBusqueda({ busqueda: textoBusqueda([fila.nombre]) }, valor),
    },
  ];
  if (areas.size) {
    filtros.push({
      id: 'area',
      label: 'Centro de costo',
      field: 'area',
      type: 'select',
      emptyLabel: 'Todos',
      options: [...areas].sort((a, b) => a.localeCompare(b, 'es')),
      initialValue: departamento || undefined,
    });
  }
  return filtros;
}

/** El centro de costo va bajo el nombre en pantalla; en el archivo, en su propia columna. */
export function filasCsv(filas: readonly FilaReporte[], columnas: readonly Columna[]): string[][] {
  const conArea = filas.some((f) => f.area);
  const conDatos = columnas.filter((c) => c.field);
  const insertar = <T>(celdas: T[], area: T): T[] =>
    conArea ? [celdas[0], area, ...celdas.slice(1)] : celdas;
  return [
    insertar(
      conDatos.map((c) => c.header),
      'Centro de costo',
    ),
    ...filas.map((fila, indice) => {
      const celdas = conDatos.map((c) => {
        const valor = c.field ? fila[c.field] : '';
        return String(c.format ? c.format(valor, fila, indice) : (valor ?? ''));
      });
      if (fila.sinSaldo) celdas[0] = `${celdas[0]} (falta saldo de partida)`;
      return insertar(celdas, fila.area ?? '');
    }),
  ];
}
