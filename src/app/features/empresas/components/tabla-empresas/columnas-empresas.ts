import type { DataGridColumn, DataGridFilter } from '../../../../shared/components/ui/data-grid';
import { contieneBusqueda } from '../../../../shared/dominio/busqueda';
import type { EmpresaVista } from '../../models/empresa-vista.model';

const textoORaya = (valor: unknown) => String(valor || '—');

export const COLUMNAS_EMPRESAS: DataGridColumn<EmpresaVista>[] = [
  {
    id: 'razonSocial',
    header: 'Razón social',
    field: 'razonSocial',
    minWidth: '236px',
    hideable: false,
  },
  {
    id: 'rut',
    header: 'RUT',
    field: 'rutFormateado',
    width: '124px',
    priorityResponsive: 'tertiary',
  },
  {
    id: 'comuna',
    header: 'Comuna',
    field: 'comuna',
    width: '112px',
    format: textoORaya,
    priorityResponsive: 'tertiary',
  },
  {
    id: 'plan',
    header: 'Plan',
    field: 'planNombre',
    width: '100px',
    ayuda: 'Lo que contrató. Sin plan, la empresa usa todo.',
    priorityResponsive: 'tertiary',
  },
  {
    id: 'mutual',
    header: 'Mutual',
    field: 'mutualNombre',
    width: '106px',
    ayuda: 'Administra el seguro de accidentes del trabajo, que paga la empresa.',
    format: textoORaya,
    priorityResponsive: 'tertiary',
  },
  {
    id: 'ausencias',
    header: 'Descuento de ausencias',
    field: 'ausencias',
    width: '190px',
    ayuda: 'Cómo se valora un día no trabajado.',
    // Se ve en la ficha: con el plan, la grilla ya no la alcanza a mostrar entera.
    visible: false,
    priorityResponsive: 'tertiary',
  },
  {
    id: 'trabajadores',
    header: 'Trabajadores',
    field: 'trabajadores',
    type: 'number',
    align: 'right',
    width: '114px',
    format: (valor) => String(valor ?? '—'),
    priorityResponsive: 'tertiary',
  },
  {
    id: 'datos',
    header: 'Datos',
    field: 'datosTexto',
    minWidth: '210px',
    hideable: false,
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

export const FILTROS_EMPRESAS: DataGridFilter<EmpresaVista>[] = [
  {
    id: 'busqueda',
    label: 'Buscar',
    field: 'busqueda',
    type: 'text',
    placeholder: 'Razón social o RUT',
    predicate: contieneBusqueda,
  },
  {
    id: 'completa',
    label: 'Datos',
    field: 'completa',
    type: 'select',
    emptyLabel: 'Todos',
    options: [
      { value: 'si', label: 'Completos' },
      { value: 'no', label: 'Incompletos' },
    ],
  },
];
