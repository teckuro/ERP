import type { DataGridColumn, DataGridFilter } from '../../../../shared/components/ui/data-grid';
import { contieneBusqueda, textoBusqueda } from '../../../../shared/dominio/busqueda';
import { formatearFecha } from '../../../../shared/dominio/fecha';
import { formatearClp } from '../../../../shared/dominio/moneda';
import { ESTADOS_FINIQUITO, type FilaFiniquito } from '../../presenters/finiquitos-vista.presenter';

export const COLUMNAS_FINIQUITOS: DataGridColumn<FilaFiniquito>[] = [
  {
    id: 'nombre',
    header: 'Trabajador',
    field: 'nombre',
    minWidth: '200px',
    hideable: false,
    priorityResponsive: 'primary',
  },
  {
    id: 'causal',
    header: 'Causal',
    field: 'causal',
    minWidth: '240px',
    ayuda: 'Motivo legal del término. Define qué indemnizaciones corresponden.',
    sinTituloEnMovil: true,
    priorityResponsive: 'secondary',
  },
  {
    id: 'termino',
    header: 'Término',
    field: 'termino',
    width: '118px',
    format: (valor) => formatearFecha(String(valor)),
    priorityResponsive: 'tertiary',
  },
  {
    id: 'pagarAntes',
    header: 'Plazo de pago',
    field: 'pagarAntes',
    width: '160px',
    ayuda: 'La ley da diez días hábiles desde el término. El sábado cuenta.',
    format: (_, fila) => fila.pagarAntesTexto,
    priorityResponsive: 'tertiary',
  },
  {
    id: 'estado',
    header: 'Estado',
    field: 'ordenEstado',
    type: 'number',
    width: '136px',
    hideable: false,
    format: (_, fila) => fila.estadoTexto,
    sinTituloEnMovil: true,
    priorityResponsive: 'secondary',
  },
  {
    id: 'total',
    header: 'A pagar',
    field: 'total',
    type: 'number',
    align: 'right',
    width: '140px',
    destacada: true,
    ayuda: 'Lo que se paga, ya descontados préstamos y otros.',
    format: (valor) => formatearClp(Number(valor)),
    total: (filas) => formatearClp(filas.reduce((suma, fila) => suma + fila.total, 0)),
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

export const filtrosFiniquitos = (
  filas: readonly FilaFiniquito[],
): DataGridFilter<FilaFiniquito>[] => [
  {
    id: 'busqueda',
    label: 'Buscar trabajador',
    field: 'nombre',
    type: 'text',
    placeholder: 'Nombre o RUT',
    predicate: (fila, valor) =>
      contieneBusqueda({ busqueda: textoBusqueda([fila.nombre], fila.rut) }, valor),
  },
  {
    id: 'causal',
    label: 'Causal',
    field: 'causal',
    type: 'select',
    emptyLabel: 'Todas',
    options: [...new Set(filas.map((fila) => fila.causal))].sort((a, b) =>
      a.localeCompare(b, 'es'),
    ),
  },
  {
    id: 'estado',
    label: 'Estado',
    field: 'estadoTexto',
    type: 'select',
    emptyLabel: 'Todos',
    options: [
      ...new Set([
        ...Object.values(ESTADOS_FINIQUITO).map((estado) => estado.texto),
        ...filas.map((fila) => fila.estadoTexto),
      ]),
    ],
  },
];
