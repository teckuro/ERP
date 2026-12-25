import type { DataGridColumn, DataGridFilter } from '../../../../shared/components/ui/data-grid';
import { contieneBusqueda, textoBusqueda } from '../../../../shared/dominio/busqueda';
import { formatearFecha } from '../../../../shared/dominio/fecha';
import {
  ESTADOS_VENCIMIENTO,
  type FilaVencimiento,
} from '../../presenters/vencimientos-vista.presenter';

export const COLUMNAS_VENCIMIENTOS: DataGridColumn<FilaVencimiento>[] = [
  {
    id: 'fecha',
    header: 'Fecha',
    field: 'fecha',
    width: '126px',
    format: (valor) => formatearFecha(String(valor)),
    priorityResponsive: 'tertiary',
  },
  {
    id: 'titulo',
    header: 'Qué hay que hacer',
    field: 'titulo',
    minWidth: '300px',
    hideable: false,
    priorityResponsive: 'primary',
  },
  {
    id: 'tipo',
    header: 'Tipo',
    field: 'tipo',
    width: '136px',
    priorityResponsive: 'tertiary',
  },
  {
    id: 'plazo',
    header: 'Plazo',
    field: 'dias',
    type: 'number',
    align: 'right',
    width: '126px',
    format: (_, fila) => fila.plazo,
    sinTituloEnMovil: true,
    priorityResponsive: 'secondary',
  },
  {
    id: 'estado',
    header: 'Estado',
    field: 'ordenEstado',
    type: 'number',
    width: '150px',
    hideable: false,
    format: (_, fila) => fila.estadoTexto,
    sinTituloEnMovil: true,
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

export const filtrosVencimientos = (
  filas: readonly FilaVencimiento[],
): DataGridFilter<FilaVencimiento>[] => [
  {
    id: 'busqueda',
    label: 'Buscar',
    field: 'titulo',
    type: 'text',
    placeholder: 'Plazo o trabajador',
    predicate: (fila, valor) => contieneBusqueda({ busqueda: textoBusqueda([fila.titulo]) }, valor),
  },
  {
    id: 'tipo',
    label: 'Tipo',
    field: 'tipo',
    type: 'select',
    emptyLabel: 'Todos',
    options: [...new Set(filas.map((fila) => fila.tipo))].sort((a, b) => a.localeCompare(b, 'es')),
  },
  {
    id: 'estado',
    label: 'Estado',
    field: 'estadoTexto',
    type: 'select',
    emptyLabel: 'Todos',
    options: Object.values(ESTADOS_VENCIMIENTO).map((e) => e.texto),
  },
];
