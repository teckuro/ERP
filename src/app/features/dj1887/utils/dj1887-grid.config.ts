import type { DataGridColumn, DataGridFilter } from '../../../shared/components/ui/data-grid';
import { contieneBusqueda } from '../../../shared/dominio/busqueda';
import { formatearClp } from '../../../shared/dominio/moneda';
import { ETIQUETAS_ESTADO_DJ, type FilaDj } from '../presenters/dj1887-vista.presenter';

type Columna = DataGridColumn<FilaDj>;

const monto = (
  id: 'renta' | 'impuesto' | 'noGravada',
  header: string,
  ayuda: string,
  extra: Partial<Columna> = {},
): Columna => ({
  id,
  header,
  field: id,
  type: 'number',
  align: 'right',
  width: '150px',
  priorityResponsive: 'tertiary',
  ayuda,
  format: (valor) => formatearClp(Number(valor)),
  total: (filas) => formatearClp(filas.reduce((total, fila) => total + fila[id], 0)),
  ...extra,
});

export const COLUMNAS_DJ: Columna[] = [
  {
    id: 'nombre',
    header: 'Trabajador',
    field: 'nombre',
    minWidth: '210px',
    hideable: false,
    priorityResponsive: 'primary',
  },
  { id: 'rut', header: 'RUT', field: 'rut', width: '130px', priorityResponsive: 'tertiary' },
  {
    id: 'estado',
    header: 'Estado',
    field: 'ordenEstado',
    type: 'number',
    width: '150px',
    filterable: true,
    priorityResponsive: 'secondary',
    ayuda: 'El archivo se puede descargar cuando a nadie le falta corregir nada.',
    format: (_, fila) => fila.estadoTexto,
  },
  {
    id: 'meses',
    header: 'Meses',
    field: 'meses',
    type: 'number',
    align: 'right',
    width: '90px',
    priorityResponsive: 'tertiary',
    ayuda: 'Meses del año con rentas.',
  },
  monto('renta', 'Renta neta', 'Haberes que pagan impuesto menos cotizaciones, actualizado.', {
    destacada: true,
    priorityResponsive: 'secondary',
  }),
  monto('impuesto', 'Impuesto único', 'Impuesto retenido en el año, actualizado.'),
  monto('noGravada', 'No gravada', 'Colación, movilización, indemnizaciones y similares.'),
  {
    id: 'acciones',
    header: 'Acciones',
    width: '100px',
    align: 'center',
    sortable: false,
    hideable: false,
    priorityResponsive: 'tertiary',
  },
];

export const FILTROS_DJ: DataGridFilter<FilaDj>[] = [
  {
    id: 'busqueda',
    label: 'Buscar trabajador',
    field: 'busqueda',
    type: 'text',
    placeholder: 'Nombre o RUT',
    predicate: contieneBusqueda,
  },
  {
    id: 'estado',
    label: 'Estado',
    field: 'estado',
    type: 'select',
    emptyLabel: 'Todos',
    options: Object.entries(ETIQUETAS_ESTADO_DJ).map(([value, label]) => ({ value, label })),
  },
];
