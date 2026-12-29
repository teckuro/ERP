import type { DataGridColumn, DataGridFilter } from '../../../../shared/components/ui/data-grid';
import { contieneBusqueda } from '../../../../shared/dominio/busqueda';
import { formatearFecha } from '../../../../shared/dominio/fecha';
import { formatearClp } from '../../../../shared/dominio/moneda';
import type { LiquidacionFila } from '../../models/liquidacion-vista.model';
import { ETIQUETAS_ESTADO_LIQUIDACION } from '../../presenters/liquidaciones-vista.presenter';
import { etiquetaFormaPago } from '../../rules/liquidaciones-pago.rules';

const CON_FILTRO = new Set(['centroCosto', 'estado']);
const EN_MOVIL = new Set(['liquido', 'estado']);

const monto = (
  id: 'haberes' | 'descuentos' | 'liquido',
  header: string,
  ayuda: string,
): DataGridColumn<LiquidacionFila> => ({
  id,
  header,
  field: id,
  type: 'number',
  align: 'right',
  width: '117px',
  destacada: id === 'liquido',
  ayuda,
  format: (valor) => formatearClp(Number(valor)),
  total: (filas) => formatearClp(filas.reduce((total, fila) => total + fila[id], 0)),
});

// Anchos justos: desde 1024 px se ven todas las columnas sin deslizar.
const COLUMNAS: DataGridColumn<LiquidacionFila>[] = [
  { id: 'nombre', header: 'Trabajador', field: 'nombre', minWidth: '176px', hideable: false },
  { id: 'rut', header: 'RUT', field: 'rut', width: '120px' },
  { id: 'cargo', header: 'Cargo', field: 'cargo', width: '180px', visible: false },
  {
    id: 'centroCosto',
    header: 'Centro de costo',
    field: 'centroCosto',
    width: '170px',
    visible: false,
  },
  {
    id: 'estado',
    header: 'Estado',
    field: 'ordenEstado',
    type: 'number',
    width: '136px',
    ayuda: 'Primero se autoriza y después se registra el pago.',
    format: (_, fila) => [fila.estadoTexto, fila.notaEstado].filter(Boolean).join('. '),
  },
  {
    id: 'pagadaEl',
    header: 'Pagada el',
    field: 'pagadaEl',
    width: '94px',
    format: (valor) => formatearFecha(String(valor || '')),
  },
  {
    id: 'formaPago',
    header: 'Forma de pago',
    width: '140px',
    visible: false,
    sortable: false,
    format: (_, fila) => etiquetaFormaPago(fila.liquidacion.formaPago),
  },
  monto('haberes', 'Haberes', 'Todo lo que gana la persona antes de descuentos.'),
  monto('descuentos', 'Descuentos', 'AFP, salud, seguro de cesantía, impuesto y otros descuentos.'),
  monto('liquido', 'Líquido', 'Lo que recibe la persona: haberes menos descuentos.'),
  {
    id: 'acciones',
    header: 'Acciones',
    width: '130px',
    align: 'center',
    sortable: false,
    hideable: false,
  },
];

export const COLUMNAS_LIQUIDACIONES = COLUMNAS.map((columna) => ({
  ...columna,
  filterable: CON_FILTRO.has(columna.id),
  showFilterWhenHidden: CON_FILTRO.has(columna.id),
  priorityResponsive:
    columna.id === 'nombre'
      ? ('primary' as const)
      : EN_MOVIL.has(columna.id)
        ? ('secondary' as const)
        : ('tertiary' as const),
}));

export function filtrosLiquidaciones(
  filas: readonly LiquidacionFila[],
): DataGridFilter<LiquidacionFila>[] {
  return [
    {
      id: 'busqueda',
      label: 'Buscar trabajador',
      field: 'busqueda',
      type: 'text',
      placeholder: 'Nombre o RUT',
      predicate: contieneBusqueda,
    },
    {
      id: 'centroCosto',
      label: 'Centro de costo',
      field: 'centroCosto',
      type: 'select',
      emptyLabel: 'Todos',
      options: [...new Set(filas.map((fila) => fila.centroCosto))].sort((a, b) =>
        a.localeCompare(b, 'es'),
      ),
    },
    {
      id: 'estado',
      label: 'Estado',
      field: 'estadoVisible',
      type: 'select',
      emptyLabel: 'Todos',
      options: Object.entries(ETIQUETAS_ESTADO_LIQUIDACION).map(([value, label]) => ({
        value,
        label,
      })),
    },
  ];
}
