import type { DataGridColumn, DataGridFilter } from '../../../../shared/components/ui/data-grid';
import { contieneBusqueda, textoBusqueda } from '../../../../shared/dominio/busqueda';
import { formatearFecha } from '../../../../shared/dominio/fecha';
import {
  diasTexto,
  ESTADOS_SOLICITUD,
  SITUACIONES,
  type FilaSaldo,
  type FilaSolicitud,
} from '../../presenters/vacaciones-vista.presenter';

const fecha = (valor: unknown): string => formatearFecha(valor ? String(valor) : null);
const dias = (valor: unknown): string => diasTexto(Number(valor));

export const COLUMNAS_SALDOS: DataGridColumn<FilaSaldo>[] = [
  {
    id: 'nombre',
    header: 'Trabajador',
    field: 'nombre',
    minWidth: '180px',
    hideable: false,
    priorityResponsive: 'primary',
  },
  {
    id: 'ingreso',
    header: 'Ingreso',
    field: 'ingreso',
    width: '104px',
    format: fecha,
    priorityResponsive: 'tertiary',
  },
  {
    id: 'ganados',
    header: 'Ganados',
    field: 'ganados',
    type: 'number',
    align: 'right',
    width: '100px',
    ayuda:
      'Días hábiles ganados según los que le corresponden al año, sin los progresivos. ' +
      'Con saldo de partida, es ese saldo más lo ganado desde entonces.',
    format: dias,
    priorityResponsive: 'tertiary',
  },
  {
    id: 'progresivos',
    header: 'Progresivos',
    field: 'progresivos',
    type: 'number',
    align: 'right',
    width: '122px',
    widthClass: 'data-grid-solo-ancho',
    ayuda:
      'Días extra al año para quien suma más de 10 años de trabajo, contando hasta 10 con otros empleadores.',
    format: dias,
    priorityResponsive: 'tertiary',
  },
  {
    id: 'tomados',
    header: 'Tomados',
    field: 'tomados',
    type: 'number',
    align: 'right',
    width: '102px',
    ayuda: 'Días ya usados o con vacaciones aprobadas.',
    format: dias,
    priorityResponsive: 'tertiary',
  },
  {
    id: 'saldo',
    header: 'Saldo',
    field: 'saldo',
    type: 'number',
    align: 'right',
    width: '96px',
    destacada: true,
    ayuda: 'Días hábiles que le quedan. Lunes a viernes, sin feriados.',
    format: dias,
    sinTituloEnMovil: true,
    priorityResponsive: 'secondary',
  },
  {
    id: 'proxima',
    header: 'Próximas',
    field: 'proximaDesde',
    width: '130px',
    format: (_, fila) => fila.proxima,
    priorityResponsive: 'tertiary',
  },
  {
    id: 'situacion',
    header: 'Situación',
    field: 'situacionTexto',
    width: '182px',
    hideable: false,
    sinTituloEnMovil: true,
    priorityResponsive: 'secondary',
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

export const COLUMNAS_SOLICITUDES: DataGridColumn<FilaSolicitud>[] = [
  {
    id: 'nombre',
    header: 'Trabajador',
    field: 'nombre',
    minWidth: '210px',
    hideable: false,
    priorityResponsive: 'primary',
  },
  {
    id: 'desde',
    header: 'Desde',
    field: 'desde',
    width: '124px',
    format: fecha,
    priorityResponsive: 'tertiary',
  },
  {
    id: 'hasta',
    header: 'Hasta',
    field: 'hasta',
    width: '124px',
    format: fecha,
    priorityResponsive: 'tertiary',
  },
  {
    id: 'dias',
    header: 'Días hábiles',
    field: 'dias',
    type: 'number',
    align: 'right',
    width: '138px',
    ayuda: 'De lunes a viernes, sin contar feriados.',
    sinTituloEnMovil: true,
    priorityResponsive: 'secondary',
  },
  {
    id: 'pedidaEl',
    header: 'Pedida el',
    field: 'pedidaEl',
    width: '124px',
    format: fecha,
    priorityResponsive: 'tertiary',
  },
  {
    id: 'estado',
    header: 'Estado',
    field: 'ordenEstado',
    type: 'number',
    width: '152px',
    hideable: false,
    format: (_, fila) => fila.estadoTexto,
    sinTituloEnMovil: true,
    priorityResponsive: 'secondary',
  },
  {
    id: 'comprobante',
    header: 'Comprobante',
    field: 'comprobante',
    width: '136px',
    priorityResponsive: 'tertiary',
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

function filtroBusqueda<T extends FilaSaldo | FilaSolicitud>(): DataGridFilter<T> {
  return {
    id: 'busqueda',
    label: 'Buscar trabajador',
    field: 'nombre',
    type: 'text',
    placeholder: 'Nombre o RUT',
    predicate: (fila, valor) =>
      contieneBusqueda({ busqueda: textoBusqueda([fila.nombre], fila.rut) }, valor),
  };
}

function filtroArea<T extends FilaSaldo | FilaSolicitud>(filas: readonly T[]): DataGridFilter<T> {
  return {
    id: 'area',
    label: 'Departamento',
    field: 'area',
    type: 'select',
    emptyLabel: 'Todos',
    ayuda: 'Área de la empresa donde trabaja.',
    options: [...new Set(filas.map((fila) => fila.area))].sort((a, b) => a.localeCompare(b, 'es')),
  };
}

export const filtrosSaldos = (filas: readonly FilaSaldo[]): DataGridFilter<FilaSaldo>[] => [
  filtroBusqueda<FilaSaldo>(),
  filtroArea(filas),
  {
    id: 'situacion',
    label: 'Situación',
    field: 'situacionTexto',
    type: 'select',
    emptyLabel: 'Todas',
    options: Object.values(SITUACIONES).map((s) => s.texto),
  },
];

export const filtrosSolicitudes = (
  filas: readonly FilaSolicitud[],
): DataGridFilter<FilaSolicitud>[] => [
  filtroBusqueda<FilaSolicitud>(),
  filtroArea(filas),
  {
    id: 'estado',
    label: 'Estado',
    field: 'estadoTexto',
    type: 'select',
    emptyLabel: 'Todos',
    options: Object.values(ESTADOS_SOLICITUD).map((e) => e.texto),
  },
];
