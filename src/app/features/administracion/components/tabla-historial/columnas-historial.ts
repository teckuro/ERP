import type { DataGridColumn, DataGridFilter } from '../../../../shared/components/ui/data-grid';
import { contieneBusqueda } from '../../../../shared/dominio/busqueda';
import type { CambioVista } from '../../models/administracion-vista.model';

export const COLUMNAS_HISTORIAL: DataGridColumn<CambioVista>[] = [
  {
    id: 'fecha',
    header: 'Cuándo',
    field: 'fecha',
    width: '164px',
    hideable: false,
    format: (_, fila) => fila.fechaTexto,
    priorityResponsive: 'tertiary',
  },
  { id: 'titulo', header: 'Qué se hizo', field: 'titulo', minWidth: '240px', hideable: false },
  {
    id: 'sobre',
    header: 'Sobre',
    field: 'sobre',
    minWidth: '200px',
    ayuda: 'El usuario o el perfil que se cambió.',
    priorityResponsive: 'tertiary',
  },
  {
    id: 'quien',
    header: 'Quién',
    field: 'quien',
    minWidth: '180px',
    priorityResponsive: 'tertiary',
  },
  {
    id: 'estado',
    header: 'Resultado',
    field: 'estadoTexto',
    width: '152px',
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

const opciones = (valores: readonly string[]) =>
  [...new Set(valores)]
    .sort((a, b) => a.localeCompare(b, 'es'))
    .map((valor) => ({ value: valor, label: valor }));

export function filtrosHistorial(cambios: readonly CambioVista[]): DataGridFilter<CambioVista>[] {
  return [
    {
      id: 'busqueda',
      label: 'Buscar',
      field: 'busqueda',
      type: 'text',
      placeholder: 'Cambio, usuario o perfil',
      predicate: contieneBusqueda,
    },
    {
      id: 'quien',
      label: 'Quién',
      field: 'quien',
      type: 'select',
      emptyLabel: 'Todos',
      options: opciones(cambios.map(({ quien }) => quien)),
    },
    {
      id: 'desde',
      label: 'Desde',
      field: 'dia',
      type: 'date',
      predicate: (cambio, valor) =>
        typeof valor !== 'string' || !valor || cambio.dia >= valor.slice(0, 10),
    },
  ];
}
