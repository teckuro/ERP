import type { DataGridColumn, DataGridFilter } from '../../../../shared/components/ui/data-grid';
import { contieneBusqueda } from '../../../../shared/dominio/busqueda';
import { formatearClp } from '../../../../shared/dominio/moneda';
import type { DeclaracionFila, TipoDeclaracion } from '../../models/declaracion-vista.model';
import { ETIQUETAS_ESTADO_DECLARACION } from '../../presenters/declaraciones-vista.presenter';

type Columna = DataGridColumn<DeclaracionFila>;

const CON_FILTRO = new Set(['departamento', 'estado']);
const EN_MOVIL = new Set(['liquido', 'pagar', 'estado']);

const monto = (
  id: 'haberes' | 'descuentos' | 'liquido' | 'imponible' | 'pagar',
  header: string,
  ayuda: string,
): Columna => ({
  id,
  header,
  field: id,
  type: 'number',
  align: 'right',
  width: '144px',
  destacada: id === 'liquido' || id === 'pagar',
  ayuda,
  format: (valor) => formatearClp(Number(valor)),
  total: (filas) => formatearClp(filas.reduce((total, fila) => total + fila[id], 0)),
});

const INICIO: Columna[] = [
  { id: 'nombre', header: 'Trabajador', field: 'nombre', minWidth: '210px', hideable: false },
  { id: 'rut', header: 'RUT', field: 'rut', width: '130px' },
  {
    id: 'departamento',
    header: 'Departamento',
    field: 'departamento',
    width: '170px',
    visible: false,
  },
  {
    id: 'estado',
    header: 'Estado',
    field: 'ordenEstado',
    type: 'number',
    width: '150px',
    ayuda: 'El archivo se puede descargar cuando a nadie le falta corregir nada.',
    format: (_, fila) => fila.estadoTexto,
  },
];

const DIAS: Columna = {
  id: 'dias',
  header: 'Días',
  field: 'dias',
  type: 'number',
  align: 'right',
  width: '84px',
  ayuda: 'Días trabajados que se informan en el mes.',
  format: (valor) => (valor == null ? '—' : String(valor)),
};

const ACCIONES: Columna = {
  id: 'acciones',
  header: 'Acciones',
  width: '100px',
  align: 'center',
  sortable: false,
  hideable: false,
};

const conPrioridad = (columnas: Columna[]): Columna[] =>
  columnas.map((columna) => ({
    ...columna,
    filterable: CON_FILTRO.has(columna.id),
    showFilterWhenHidden: CON_FILTRO.has(columna.id),
    priorityResponsive:
      columna.id === 'nombre' ? 'primary' : EN_MOVIL.has(columna.id) ? 'secondary' : 'tertiary',
  }));

export const COLUMNAS_DECLARACION: Readonly<Record<TipoDeclaracion, Columna[]>> = {
  previred: conPrioridad([
    ...INICIO,
    { id: 'afp', header: 'AFP', field: 'afp', width: '130px' },
    { id: 'salud', header: 'Salud', field: 'salud', width: '150px' },
    DIAS,
    monto('imponible', 'Renta imponible', 'Monto sobre el que se calculan AFP, salud y cesantía.'),
    monto('pagar', 'A pagar', 'Lo descontado a la persona más lo que aporta la empresa.'),
    ACCIONES,
  ]),
  lre: conPrioridad([
    ...INICIO,
    DIAS,
    monto('haberes', 'Haberes', 'Todo lo que gana la persona antes de descuentos.'),
    monto(
      'descuentos',
      'Descuentos',
      'AFP, salud, seguro de cesantía, impuesto y otros descuentos.',
    ),
    monto('liquido', 'Líquido', 'Lo que recibe la persona: haberes menos descuentos.'),
    ACCIONES,
  ]),
};

export function filtrosDeclaraciones(
  filas: readonly DeclaracionFila[],
): DataGridFilter<DeclaracionFila>[] {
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
      id: 'departamento',
      label: 'Departamento',
      field: 'departamento',
      type: 'select',
      emptyLabel: 'Todos',
      options: [...new Set(filas.map((fila) => fila.departamento))].sort((a, b) =>
        a.localeCompare(b, 'es'),
      ),
    },
    {
      id: 'estado',
      label: 'Estado',
      field: 'estado',
      type: 'select',
      emptyLabel: 'Todos',
      options: Object.entries(ETIQUETAS_ESTADO_DECLARACION).map(([value, label]) => ({
        value,
        label,
      })),
    },
  ];
}
