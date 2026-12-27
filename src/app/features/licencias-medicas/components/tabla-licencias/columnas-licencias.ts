import type { DataGridColumn, DataGridFilter } from '../../../../shared/components/ui/data-grid';
import { contieneBusqueda } from '../../../../shared/dominio/busqueda';
import { formatearFechaHora } from '../../../../shared/dominio/fecha';
import { ETIQUETAS_TIPO_LICENCIA } from '../../models/licencia-medica.model';
import type { LicenciaFila } from '../../models/licencia-vista.model';

export const COLUMNAS_LICENCIAS: DataGridColumn<LicenciaFila>[] = [
  {
    id: 'nombre',
    header: 'Trabajador',
    field: 'nombre',
    minWidth: '210px',
    hideable: false,
    priorityResponsive: 'primary',
  },
  {
    id: 'folio',
    header: 'Folio',
    field: 'folio',
    width: '132px',
    ayuda: 'Número que identifica la licencia ante la Compin, la isapre o la mutual.',
    format: (valor) => String(valor || '—'),
    priorityResponsive: 'tertiary',
  },
  {
    id: 'tipo',
    header: 'Tipo',
    field: 'tipoTexto',
    minWidth: '180px',
    priorityResponsive: 'tertiary',
  },
  {
    id: 'vigencia',
    header: 'Vigencia',
    field: 'desde',
    width: '196px',
    ayuda: 'Primer y último día de reposo.',
    format: (_, fila) => fila.vigencia,
    sinTituloEnMovil: true,
    priorityResponsive: 'tertiary',
  },
  {
    id: 'dias',
    header: 'Días',
    field: 'dias',
    type: 'number',
    align: 'right',
    width: '88px',
    format: (valor) => (valor == null ? '—' : String(valor)),
    sinTituloEnMovil: true,
    priorityResponsive: 'secondary',
  },
  {
    id: 'estado',
    header: 'Estado',
    field: 'ordenEstado',
    type: 'number',
    width: '146px',
    hideable: false,
    format: (_, fila) => fila.estadoTexto,
    priorityResponsive: 'secondary',
  },
  {
    id: 'llegoPor',
    header: 'Llegó por',
    field: 'llegoPor',
    width: '128px',
    ayuda: 'Correo: la reenviaron a la casilla del ERP. Manual: la registró una persona.',
    priorityResponsive: 'tertiary',
  },
  {
    id: 'fechaCreacion',
    header: 'Recibida',
    field: 'fechaCreacion',
    width: '150px',
    visible: false,
    format: (valor) => formatearFechaHora(valor ? String(valor) : null),
    priorityResponsive: 'tertiary',
  },
  {
    id: 'acciones',
    header: 'Acciones',
    width: '104px',
    align: 'center',
    sortable: false,
    hideable: false,
    priorityResponsive: 'secondary',
  },
];

export const FILTROS_LICENCIAS: DataGridFilter<LicenciaFila>[] = [
  {
    id: 'busqueda',
    label: 'Buscar',
    field: 'busqueda',
    type: 'text',
    placeholder: 'Trabajador, RUT o folio',
    predicate: contieneBusqueda,
  },
  {
    id: 'tipo',
    label: 'Tipo',
    field: 'tipo',
    type: 'select',
    emptyLabel: 'Todos',
    options: Object.entries(ETIQUETAS_TIPO_LICENCIA).map(([value, label]) => ({ value, label })),
  },
];
