import type { DataGridColumn, DataGridFilter } from '../../../shared/components/ui/data-grid';
import type { EmpresaListadoFila } from '../models/empresa.model';

const textoODash = (value: unknown) => (value ? String(value) : '—');

export const EMPRESA_GRID_COLUMNS: DataGridColumn<EmpresaListadoFila>[] = [
  { id: 'rut', header: 'RUT', field: 'rutFormateado', width: '120px', sortable: true },
  { id: 'razonSocial', header: 'Razón social', field: 'razonSocial', sortable: true, priorityResponsive: 'primary' },
  { id: 'comuna', header: 'Comuna', field: 'comuna', sortable: true, format: textoODash },
  { id: 'mutual', header: 'Mutual', field: 'organismoMutualNombre', sortable: true },
  {
    id: 'ausencias',
    header: 'Descuento de ausencias',
    field: 'metodoDescuentoAusencias',
    sortable: true,
    format: (value: unknown) => (value === 'DIAS_MES' ? 'Días del mes' : 'Base 30 días'),
  },
  { id: 'estado', header: 'Datos', field: 'estadoDatos', sortable: true, width: '110px' },
  { id: 'acciones', header: '', sortable: false, filterable: false, width: '56px' },
];

export const EMPRESA_GRID_FILTERS: DataGridFilter<EmpresaListadoFila>[] = [
  {
    id: 'razonSocial',
    label: 'Razón social',
    field: 'razonSocial',
    type: 'text',
    operator: 'contains',
    emptyLabel: 'Todas',
  },
  {
    id: 'comuna',
    label: 'Comuna',
    field: 'comuna',
    type: 'text',
    operator: 'contains',
    emptyLabel: 'Todas',
  },
  {
    id: 'ausencias',
    label: 'Descuento de ausencias',
    field: 'metodoDescuentoAusencias',
    type: 'select',
    emptyLabel: 'Todos',
    options: [
      { label: 'Base 30 días', value: 'BASE_30' },
      { label: 'Días del mes', value: 'DIAS_MES' },
    ],
  },
  {
    id: 'estado',
    label: 'Datos',
    field: 'estadoDatos',
    type: 'select',
    emptyLabel: 'Todos',
    options: [
      { label: 'Completa', value: 'Completa' },
      { label: 'Revisar', value: 'Revisar' },
    ],
  },
];

export const EMPRESA_GRID_PERSISTENCE_KEY = 'empresas.listado.v2.dg';
