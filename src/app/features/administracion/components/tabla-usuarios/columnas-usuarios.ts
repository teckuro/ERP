import type { DataGridColumn, DataGridFilter } from '../../../../shared/components/ui/data-grid';
import { contieneBusqueda } from '../../../../shared/dominio/busqueda';
import type { EstadoUsuario, UsuarioVista } from '../../models/administracion-vista.model';
import { TEXTOS_ESTADO_USUARIO } from '../../presenters/administracion-vista.presenter';

export const COLUMNAS_USUARIOS: DataGridColumn<UsuarioVista>[] = [
  { id: 'nombre', header: 'Nombre', field: 'nombre', minWidth: '190px', hideable: false },
  {
    id: 'correo',
    header: 'Correo',
    field: 'correo',
    minWidth: '230px',
    priorityResponsive: 'tertiary',
  },
  {
    id: 'perfil',
    header: 'Perfil',
    field: 'perfil',
    minWidth: '190px',
    ayuda: 'Define qué pantallas puede ver y editar.',
    priorityResponsive: 'tertiary',
  },
  {
    id: 'estado',
    header: 'Estado',
    field: 'ordenEstado',
    type: 'number',
    width: '200px',
    hideable: false,
    format: (_, fila) => fila.estadoTexto,
    priorityResponsive: 'secondary',
  },
  {
    id: 'ultimoIngreso',
    header: 'Último ingreso',
    field: 'ultimoIngreso',
    width: '142px',
    format: (_, fila) => fila.ultimoIngresoTexto,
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

const ESTADOS: readonly EstadoUsuario[] = ['activo', 'pendiente', 'sinAcceso'];

export function filtrosUsuarios(usuarios: readonly UsuarioVista[]): DataGridFilter<UsuarioVista>[] {
  return [
    {
      id: 'busqueda',
      label: 'Buscar',
      field: 'busqueda',
      type: 'text',
      placeholder: 'Nombre o correo',
      predicate: contieneBusqueda,
    },
    {
      id: 'perfil',
      label: 'Perfil',
      field: 'perfil',
      type: 'select',
      emptyLabel: 'Todos',
      options: [...new Set(usuarios.map(({ perfil }) => perfil))]
        .sort((a, b) => a.localeCompare(b, 'es'))
        .map((perfil) => ({ value: perfil, label: perfil })),
    },
    {
      id: 'estado',
      label: 'Estado',
      field: 'estado',
      type: 'select',
      emptyLabel: 'Todos',
      options: ESTADOS.map((estado) => ({ value: estado, label: TEXTOS_ESTADO_USUARIO[estado] })),
    },
  ];
}
