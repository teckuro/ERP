import type { DataGridColumn, DataGridFilter } from '../../../../../shared/components/ui/data-grid';
import { formatearClp } from '../../../../../shared/dominio/moneda';
import type {
  MovimientoVista,
  TrabajadorMovimientosFila,
  VistaMovimientos,
} from '../../models/movimiento-vista.model';
import {
  cantidadEnTexto,
  ETIQUETAS_ESTADO_TRABAJADOR,
  normalizarTexto,
  totalConSigno,
} from '../../presenters/movimientos-vista.presenter';

const CON_FILTRO = new Set(['departamento', 'estado']);
const EN_MOVIL = new Set(['nombre', 'suma', 'monto', 'dias', 'estado']);

/** Filtros: buscador, departamento y estado. En móvil: nombre, monto y estado. */
const presentarColumna = <T>(columna: DataGridColumn<T>): DataGridColumn<T> => ({
  ...columna,
  filterable: CON_FILTRO.has(columna.id),
  showFilterWhenHidden: CON_FILTRO.has(columna.id),
  priorityResponsive:
    columna.id === 'nombre' ? 'primary' : EN_MOVIL.has(columna.id) ? 'secondary' : 'tertiary',
});

const montoODash = (valor: unknown) => (Number(valor) > 0 ? formatearClp(Number(valor)) : '—');
const sumar = (filas: TrabajadorMovimientosFila[], campo: 'suma' | 'descuenta') =>
  formatearClp(filas.reduce((total, fila) => total + fila[campo], 0));

const contieneBusqueda = (fila: { busqueda: string }, valor: unknown) =>
  typeof valor !== 'string' ||
  normalizarTexto(valor)
    .split(' ')
    // «11.111.111-1» se busca también sin puntos ni guion.
    .every((palabra) =>
      fila.busqueda.includes(
        /^[\d.-]+[\dk]$/.test(palabra) ? palabra.replace(/[.-]/g, '') : palabra,
      ),
    );

const COLUMNAS: DataGridColumn<TrabajadorMovimientosFila>[] = [
  {
    id: 'nombre',
    header: 'Trabajador',
    field: 'nombre',
    minWidth: '210px',
    hideable: false,
  },
  { id: 'rut', header: 'RUT', field: 'rut', width: '130px', visible: false },
  { id: 'cargo', header: 'Cargo', field: 'cargo', width: '180px', visible: false },
  {
    id: 'departamento',
    header: 'Departamento',
    field: 'departamento',
    width: '170px',
    visible: false,
  },
  { id: 'contrato', header: 'Contrato', field: 'contrato', width: '190px', visible: false },
  {
    id: 'movimientos',
    header: 'Movimientos',
    field: 'movimientos',
    minWidth: '200px',
    ayuda: 'Haberes, descuentos y ausencias que cambian lo que se le paga este mes.',
    format: (valor) => String(valor || '—'),
  },
  {
    id: 'diasAusencia',
    header: 'Ausencias',
    field: 'diasAusencia',
    type: 'number',
    align: 'right',
    width: '124px',
    ayuda: 'Días que no trabajó este mes, incluidas las licencias.',
    format: (valor) => (Number(valor) > 0 ? cantidadEnTexto(Number(valor), 'dias') : '—'),
  },
  {
    id: 'suma',
    header: 'Suma',
    field: 'suma',
    type: 'number',
    align: 'right',
    width: '124px',
    destacada: true,
    ayuda:
      'Haberes. Lo pactado en UF, UTM o porcentaje es una estimación hasta calcular la nómina.',
    format: montoODash,
    total: (filas) => sumar(filas, 'suma'),
  },
  {
    id: 'descuenta',
    header: 'Descuenta',
    field: 'descuenta',
    type: 'number',
    align: 'right',
    width: '132px',
    destacada: true,
    ayuda: 'Descuentos. Los días de ausencia se descuentan al calcular la nómina.',
    format: montoODash,
    total: (filas) => sumar(filas, 'descuenta'),
  },
  {
    id: 'estado',
    header: 'Estado',
    field: 'ordenEstado',
    type: 'number',
    width: '168px',
    ayuda: 'Lo que falta autorizar no entra a la nómina.',
    format: (_, fila) => fila.estadoTexto,
  },
  {
    id: 'acciones',
    header: 'Acciones',
    width: '104px',
    align: 'center',
    sortable: false,
    hideable: false,
  },
];
export const COLUMNAS_TRABAJADOR = COLUMNAS.map(presentarColumna);

const filtroDepartamento = <T extends { departamento: string }>(
  filas: readonly T[],
): DataGridFilter<T> => ({
  id: 'departamento',
  label: 'Departamento',
  field: 'departamento',
  type: 'select',
  emptyLabel: 'Todos',
  options: [...new Set(filas.map((fila) => fila.departamento))].sort((a, b) =>
    a.localeCompare(b, 'es'),
  ),
});

export function filtrosTrabajador(
  filas: readonly TrabajadorMovimientosFila[],
): DataGridFilter<TrabajadorMovimientosFila>[] {
  return [
    {
      id: 'busqueda',
      label: 'Buscar trabajador',
      field: 'busqueda',
      type: 'text',
      placeholder: 'Nombre o RUT',
      predicate: contieneBusqueda,
    },
    filtroDepartamento(filas),
    {
      id: 'estado',
      label: 'Estado',
      field: 'estado',
      type: 'select',
      emptyLabel: 'Todos',
      options: Object.entries(ETIQUETAS_ESTADO_TRABAJADOR).map(([value, label]) => ({
        value,
        label,
      })),
    },
  ];
}

export function filtrosMovimiento(
  movimientos: readonly MovimientoVista[],
): DataGridFilter<MovimientoVista>[] {
  return [
    {
      id: 'busqueda',
      label: 'Buscar',
      field: 'busqueda',
      type: 'text',
      placeholder: 'Concepto, nombre o RUT',
      predicate: contieneBusqueda,
    },
    filtroDepartamento(movimientos),
    {
      id: 'estado',
      label: 'Estado',
      field: 'estado',
      type: 'select',
      emptyLabel: 'Todos',
      options: [
        { value: 'autorizar', label: 'Falta autorizar' },
        { value: 'listo', label: 'Listo' },
      ],
    },
  ];
}

export function columnasMovimiento(
  vista: Exclude<VistaMovimientos, 'trabajador'>,
): DataGridColumn<MovimientoVista>[] {
  const esAusencia = vista === 'ausencias';
  const columnas: DataGridColumn<MovimientoVista>[] = [
    {
      id: 'nombre',
      header: esAusencia ? 'Motivo' : 'Concepto',
      field: 'nombre',
      minWidth: '200px',
      hideable: false,
    },
    { id: 'persona', header: 'Para quién', field: 'persona', minWidth: '190px' },
    {
      id: 'departamento',
      header: 'Departamento',
      field: 'departamento',
      width: '170px',
      visible: false,
    },
    {
      id: 'detalle',
      header: esAusencia ? 'Fechas' : vista === 'repiten' ? 'Duración' : 'Detalle',
      field: 'detalle',
      minWidth: '180px',
    },
    ...(esAusencia
      ? [
          {
            id: 'efecto',
            header: 'En el sueldo',
            field: 'efecto',
            width: '180px',
            ayuda: 'Qué hace la ausencia con lo que se le paga.',
          } satisfies DataGridColumn<MovimientoVista>,
          {
            id: 'dias',
            header: 'Días',
            field: 'dias',
            type: 'number',
            align: 'right',
            width: '120px',
            destacada: true,
            format: (valor) => (valor == null ? '—' : cantidadEnTexto(Number(valor), 'dias')),
            total: (filas) =>
              cantidadEnTexto(
                filas.reduce((suma, fila) => suma + (fila.dias ?? 0), 0),
                'dias',
              ),
          } satisfies DataGridColumn<MovimientoVista>,
        ]
      : [
          {
            id: 'monto',
            header: 'Monto',
            field: 'monto',
            type: 'number',
            align: 'right',
            width: '150px',
            destacada: true,
            ayuda: '+ suma al sueldo y − lo descuenta.',
            format: (_, fila) => fila.montoTexto,
            total: totalConSigno,
          } satisfies DataGridColumn<MovimientoVista>,
        ]),
    {
      id: 'estado',
      header: 'Estado',
      field: 'estado',
      width: '168px',
      ayuda: 'Lo que falta autorizar no entra a la nómina.',
      format: (_, fila) => fila.estadoTexto,
    },
    {
      id: 'acciones',
      header: 'Acciones',
      width: '104px',
      align: 'center',
      sortable: false,
      hideable: false,
    },
  ];
  return columnas.map(presentarColumna);
}
