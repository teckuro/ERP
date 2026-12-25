import type { DataGridColumn, DataGridFilter } from '../../../../shared/components/ui/data-grid';
import { contieneBusqueda, textoBusqueda } from '../../../../shared/dominio/busqueda';
import { formatearFecha } from '../../../../shared/dominio/fecha';
import { formatearClp } from '../../../../shared/dominio/moneda';
import {
  ESTADOS_ARCHIVO,
  ESTADOS_PAGO,
  totalDe,
  type FilaArchivo,
  type FilaPago,
} from '../../presenters/pagos-vista.presenter';

export const COLUMNAS_PAGOS: DataGridColumn<FilaPago>[] = [
  {
    id: 'nombre',
    header: 'Trabajador',
    field: 'nombre',
    minWidth: '190px',
    hideable: false,
    priorityResponsive: 'primary',
  },
  {
    id: 'concepto',
    header: 'Qué se paga',
    field: 'concepto',
    width: '190px',
    sinTituloEnMovil: true,
    priorityResponsive: 'secondary',
  },
  {
    id: 'banco',
    header: 'Banco',
    field: 'banco',
    width: '150px',
    format: (valor) => String(valor ?? '—'),
    priorityResponsive: 'tertiary',
  },
  {
    id: 'cuenta',
    header: 'Cuenta',
    field: 'cuentaTexto',
    minWidth: '190px',
    priorityResponsive: 'tertiary',
  },
  {
    id: 'estado',
    header: 'Estado',
    field: 'ordenEstado',
    type: 'number',
    width: '196px',
    hideable: false,
    format: (_, fila) => fila.estadoTexto,
    sinTituloEnMovil: true,
    priorityResponsive: 'secondary',
  },
  {
    id: 'monto',
    header: 'Monto',
    field: 'monto',
    type: 'number',
    align: 'right',
    width: '132px',
    destacada: true,
    format: (valor) => formatearClp(Number(valor)),
    total: (filas) => formatearClp(totalDe(filas)),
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

export const COLUMNAS_ARCHIVOS: DataGridColumn<FilaArchivo>[] = [
  {
    id: 'glosa',
    header: 'Archivo',
    field: 'glosa',
    minWidth: '200px',
    hideable: false,
    priorityResponsive: 'primary',
  },
  {
    id: 'fecha',
    header: 'Fecha de pago',
    field: 'fecha',
    width: '142px',
    format: (valor) => formatearFecha(String(valor)),
    priorityResponsive: 'secondary',
  },
  {
    id: 'cuenta',
    header: 'Cuenta de la empresa',
    field: 'cuenta',
    minWidth: '230px',
    priorityResponsive: 'tertiary',
  },
  {
    id: 'cantidad',
    header: 'Pagos',
    field: 'cantidad',
    type: 'number',
    align: 'right',
    width: '92px',
    priorityResponsive: 'tertiary',
  },
  {
    id: 'rechazados',
    header: 'Rechazados',
    field: 'rechazados',
    type: 'number',
    align: 'right',
    width: '120px',
    format: (valor) => String(valor || '—'),
    priorityResponsive: 'tertiary',
  },
  {
    id: 'estado',
    header: 'Estado',
    field: 'ordenEstado',
    type: 'number',
    width: '170px',
    hideable: false,
    format: (_, fila) => fila.estadoTexto,
    sinTituloEnMovil: true,
    priorityResponsive: 'secondary',
  },
  {
    id: 'total',
    header: 'Total',
    field: 'total',
    type: 'number',
    align: 'right',
    width: '132px',
    destacada: true,
    format: (valor) => formatearClp(Number(valor)),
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

const opciones = (valores: readonly string[]) =>
  [...new Set(valores)].sort((a, b) => a.localeCompare(b, 'es'));

export const filtrosPagos = (filas: readonly FilaPago[]): DataGridFilter<FilaPago>[] => [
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
    id: 'concepto',
    label: 'Qué se paga',
    field: 'concepto',
    type: 'select',
    emptyLabel: 'Todos',
    options: opciones(filas.map((fila) => fila.concepto)),
  },
  {
    id: 'banco',
    label: 'Banco',
    field: 'banco',
    type: 'select',
    emptyLabel: 'Todos',
    options: opciones(filas.flatMap((fila) => (fila.banco ? [fila.banco] : []))),
  },
  {
    id: 'estado',
    label: 'Estado',
    field: 'estadoTexto',
    type: 'select',
    emptyLabel: 'Todos',
    options: Object.values(ESTADOS_PAGO).map((estado) => estado.texto),
  },
];

export const FILTROS_ARCHIVOS: DataGridFilter<FilaArchivo>[] = [
  {
    id: 'estado',
    label: 'Estado',
    field: 'estadoTexto',
    type: 'select',
    emptyLabel: 'Todos',
    options: Object.values(ESTADOS_ARCHIVO).map((estado) => estado.texto),
  },
];
