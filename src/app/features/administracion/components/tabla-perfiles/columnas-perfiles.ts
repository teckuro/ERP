import type { DataGridColumn } from '../../../../shared/components/ui/data-grid';
import type { PerfilVista } from '../../models/administracion-vista.model';
import { textoPantallas } from '../../presenters/administracion-vista.presenter';

const cantidad = (id: 'editar' | 'ver' | 'sin', header: string): DataGridColumn<PerfilVista> => ({
  id,
  header,
  field: id,
  type: 'number',
  align: 'right',
  width: '136px',
  format: (valor) => textoPantallas(Number(valor)),
  priorityResponsive: 'tertiary',
});

export const COLUMNAS_PERFILES: DataGridColumn<PerfilVista>[] = [
  {
    id: 'nombre',
    header: 'Perfil',
    field: 'nombre',
    minWidth: '200px',
    hideable: false,
    ayuda: 'Cada usuario tiene uno: define qué pantallas puede ver y editar.',
  },
  {
    id: 'descripcion',
    header: 'Descripción',
    field: 'descripcion',
    minWidth: '230px',
    format: (valor) => String(valor || '—'),
    priorityResponsive: 'tertiary',
  },
  {
    id: 'usan',
    header: 'Lo usan',
    field: 'usan',
    type: 'number',
    align: 'right',
    width: '116px',
    format: (_, fila) => fila.usanTexto,
    priorityResponsive: 'secondary',
  },
  cantidad('editar', 'Puede editar'),
  cantidad('ver', 'Solo puede ver'),
  cantidad('sin', 'Sin acceso a'),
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
