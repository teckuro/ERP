import type { DataGridColumn, DataGridFilter } from '../../../../shared/components/ui/data-grid';
import { contieneBusqueda } from '../../../../shared/dominio/busqueda';
import type { ConceptoVista, GrupoConcepto } from '../../models/concepto-vista.model';

type Columna = DataGridColumn<ConceptoVista>;
export type MarcaConcepto =
  'imponible' | 'tributable' | 'segunDias' | 'semanaCorrida' | 'horaExtra';

/** Qué cambia cada marca, dicho una sola vez para la grilla y el panel. */
export const MARCAS_CONCEPTO: readonly { id: MarcaConcepto; nombre: string; ayuda: string }[] = [
  {
    id: 'imponible',
    nombre: 'Imponible',
    ayuda: 'Se descuentan AFP, salud y seguro de cesantía sobre este monto.',
  },
  {
    id: 'tributable',
    nombre: 'Tributable',
    ayuda: 'Entra en la base del impuesto único.',
  },
  {
    id: 'segunDias',
    nombre: 'Según días',
    ayuda: 'Si se repite cada mes, baja con los días no trabajados.',
  },
  {
    id: 'semanaCorrida',
    nombre: 'Semana corrida',
    ayuda:
      'Entra en el cálculo de la semana corrida. Marque comisiones, tratos y bonos por metas de cada persona, no los colectivos.',
  },
  {
    id: 'horaExtra',
    nombre: 'Hora extra',
    ayuda: 'Forma parte del sueldo con que se calcula la hora extra, además del sueldo base.',
  },
];

const ANCHOS: Readonly<Record<MarcaConcepto, string>> = {
  imponible: '102px',
  tributable: '104px',
  segunDias: '108px',
  semanaCorrida: '138px',
  horaExtra: '104px',
};

const NOMBRE: Columna = {
  id: 'nombre',
  header: 'Concepto',
  field: 'nombre',
  minWidth: '172px',
  hideable: false,
};
const CODIGO: Columna = {
  id: 'codigoLibro',
  header: 'Código del libro',
  field: 'codigoLibro',
  width: '138px',
  ayuda: 'Con este código se informa en el Libro de remuneraciones de la Dirección del Trabajo.',
  format: (valor) => String(valor || '—'),
  sinTituloEnMovil: true,
};
const NOMBRE_LIBRO: Columna = {
  id: 'nombreLibro',
  header: 'Nombre en el libro',
  field: 'nombreLibro',
  width: '240px',
  visible: false,
  priorityResponsive: 'tertiary',
};
const MARCAS: Columna[] = MARCAS_CONCEPTO.map(({ id, nombre, ayuda }) => ({
  id,
  header: nombre,
  field: id,
  align: 'center',
  width: ANCHOS[id],
  ayuda,
  format: (valor) => (valor ? 'Sí' : 'No'),
  priorityResponsive: 'tertiary',
}));
const REGISTRO: Columna = {
  id: 'registro',
  header: 'Cómo se registra',
  field: 'registro',
  minWidth: '200px',
  priorityResponsive: 'tertiary',
};
const FINALES: Columna[] = [
  {
    id: 'origen',
    header: 'Origen',
    field: 'origen',
    width: '92px',
    ayuda: 'Los del sistema los exige la ley. Los de la empresa los crea usted.',
    priorityResponsive: 'tertiary',
  },
  {
    id: 'estado',
    header: 'Estado',
    field: 'ordenEstado',
    type: 'number',
    width: '126px',
    hideable: false,
    format: (_, fila) => fila.estadoTexto,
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

const CON_REGISTRO: Columna[] = [NOMBRE, CODIGO, NOMBRE_LIBRO, REGISTRO, ...FINALES];
export const COLUMNAS_CONCEPTOS: Readonly<Record<GrupoConcepto, Columna[]>> = {
  haber: [NOMBRE, CODIGO, NOMBRE_LIBRO, ...MARCAS, ...FINALES],
  descuento: CON_REGISTRO,
  aporte: CON_REGISTRO,
};

export const FILTROS_CONCEPTOS: DataGridFilter<ConceptoVista>[] = [
  {
    id: 'busqueda',
    label: 'Buscar',
    field: 'busqueda',
    type: 'text',
    placeholder: 'Nombre o código',
    predicate: contieneBusqueda,
  },
  {
    id: 'origen',
    label: 'Origen',
    field: 'origen',
    type: 'select',
    emptyLabel: 'Todos',
    options: [
      { value: 'Sistema', label: 'Del sistema' },
      { value: 'Empresa', label: 'De la empresa' },
    ],
  },
  {
    id: 'estado',
    label: 'Estado',
    field: 'estado',
    type: 'select',
    emptyLabel: 'Todos',
    options: [
      { value: 'activo', label: 'Activo' },
      { value: 'falta', label: 'Falta código' },
      { value: 'inactivo', label: 'Inactivo' },
    ],
  },
];
