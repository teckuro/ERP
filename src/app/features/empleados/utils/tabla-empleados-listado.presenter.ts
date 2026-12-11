import type {
  DataGridBulkActionOption,
  DataGridColumn,
  DataGridFilter,
} from '../../../shared/components/ui/data-grid';
import type { EmpleadoEstado, EmpleadoListado } from '../models/empleado-listado.model';
import {
  aptitudEmpleado,
  esEmpleadoApto,
  fichaRequiereAtencion,
} from '../rules/empleado-completitud-ficha.rules';
import { ETIQUETAS_TAB_FICHA_EMPLEADO } from '../rules/ficha-empleado-presentacion.rules';
import { formatearFecha } from '../../../shared/dominio/fecha';
import { altaPendiente } from '../rules/empleado-cambio-estado-masivo.rules';

/** Pestañas del listado (E5). «En alta» reúne borradores y fichas en proceso. */
export type VistaListadoEmpleados = 'activos' | 'alta' | 'todos';

export const VISTAS_LISTADO_EMPLEADOS: readonly { id: VistaListadoEmpleados; label: string }[] = [
  { id: 'activos', label: 'Activos' },
  { id: 'alta', label: 'En alta' },
  { id: 'todos', label: 'Todos' },
];

export function empleadoEnVista(empleado: EmpleadoListado, vista: VistaListadoEmpleados): boolean {
  const enAlta = altaPendiente(empleado) || empleado.estado === 'en_proceso';
  switch (vista) {
    case 'activos':
      return empleado.estado === 'activo' && !enAlta;
    case 'alta':
      return enAlta;
    case 'todos':
      return true;
  }
}

export function etiquetaEstadoEmpleado(estado: EmpleadoEstado): string {
  switch (estado) {
    case 'borrador':
      return 'Borrador';
    case 'en_proceso':
      return 'En proceso';
    case 'activo':
      return 'Activo';
    case 'suspendido':
      return 'Suspendido';
    case 'inactivo':
      return 'Inactivo';
    case 'desvinculado':
      return 'Desvinculado';
    case 'bloqueado':
      return 'Bloqueado';
  }
}

/**
 * Pone en mayúscula solo la primera letra de un cargo o texto corto, sin tocar el resto.
 * Respeta lo que se guardó: «Jefe de Turno» y «Asistente de RR.HH.» se muestran igual.
 */
export function capitalizarTextoEmpleado(value: string): string {
  const texto = value.trim();
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

export function formatearFechaIngresoListado(value: string): string {
  const match = value.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  const date = match
    ? new Date(Number(match[3]), Number(match[2]) - 1, Number(match[1]))
    : new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return formatearFecha(date);
}

const MENSAJE_FUERA_DE_NOMINA =
  'Quedarán fuera de la nómina hasta que se activen otra vez. Se omiten quienes estén en una nómina sin cerrar, quienes tengan el alta sin terminar y quienes ya estén en este estado.';

export function crearAccionesMasivasEstadoEmpleado(): DataGridBulkActionOption[] {
  return [
    {
      id: 'set-in-progress',
      label: 'En proceso',
      value: 'en_proceso',
      tone: 'info',
      confirmTitle: 'Pasar a En proceso',
      confirmLabel: 'Pasar a En proceso',
      confirmMessage: MENSAJE_FUERA_DE_NOMINA,
    },
    {
      id: 'activate',
      label: 'Activo',
      value: 'activo',
      tone: 'success',
      confirmTitle: 'Activar empleados',
      confirmLabel: 'Activar selección',
      confirmMessage:
        'Solo se activan las fichas completas, que quedan aptas para la nómina. Se omiten las fichas incompletas, las altas sin terminar y quienes ya estén activos.',
    },
    {
      id: 'suspend',
      label: 'Suspendido',
      value: 'suspendido',
      tone: 'warning',
      confirmTitle: 'Suspender empleados',
      confirmLabel: 'Suspender selección',
      confirmMessage: MENSAJE_FUERA_DE_NOMINA,
    },
    {
      id: 'deactivate',
      label: 'Inactivo',
      value: 'inactivo',
      tone: 'danger',
      confirmTitle: 'Desactivar empleados',
      confirmLabel: 'Desactivar selección',
      confirmMessage: MENSAJE_FUERA_DE_NOMINA,
    },
    {
      id: 'set-unlinked',
      label: 'Desvinculado',
      value: 'desvinculado',
      tone: 'danger',
      confirmTitle: 'Desvincular empleados',
      confirmLabel: 'Desvincular selección',
      confirmMessage:
        'Quedarán fuera de la nómina. Solo se desvincula a quien tenga fecha de término y causal en el contrato; se omiten además quienes estén en una nómina sin cerrar, quienes tengan el alta sin terminar y quienes ya estén desvinculados.',
    },
    {
      id: 'set-blocked',
      label: 'Bloqueado',
      value: 'bloqueado',
      tone: 'blocked',
      confirmTitle: 'Bloquear empleados',
      confirmLabel: 'Bloquear selección',
      confirmMessage: MENSAJE_FUERA_DE_NOMINA,
    },
  ];
}

export function etiquetaAptitudListado(empleado: EmpleadoListado): string {
  if (empleado.pasoAltaAvanzada !== null) {
    return 'Alta pendiente';
  }

  switch (aptitudEmpleado(empleado)) {
    case 'apta':
      return 'Apto';
    case 'por_validar':
      return 'Por validar';
    case 'no_aplica':
      return 'Honorarios';
    case 'no_apta':
      return empleado.estado === 'en_proceso' || empleado.estado === 'borrador'
        ? 'Ficha pendiente'
        : 'No apto';
  }
}

/** Etiqueta con los bloques que faltan, con los mismos nombres que usa la ficha. */
export function detalleAptitudListado(empleado: EmpleadoListado): string {
  const etiqueta = etiquetaAptitudListado(empleado);
  const faltan = (empleado.completitud?.bloquesPendientes ?? []).map(
    (bloque) => ETIQUETAS_TAB_FICHA_EMPLEADO[bloque],
  );

  return faltan.length > 0 ? `${etiqueta}. Falta completar: ${faltan.join(', ')}.` : etiqueta;
}

export function crearColumnasGridTablaEmpleados(): DataGridColumn<EmpleadoListado>[] {
  return [
    {
      id: 'rut',
      header: 'RUT',
      field: 'rut',
      type: 'text',
      width: '5.75rem',
      minWidth: '5.25rem',
      cellClass: 'whitespace-nowrap text-neutral-700',
      priorityResponsive: 'secondary',
      filterable: true,
      showFilterWhenHidden: true,
    },
    {
      id: 'nombre',
      header: 'Empleado',
      field: 'nombre',
      type: 'text',
      width: '14%',
      minWidth: '8.5rem',
      hideable: false,
      priorityResponsive: 'primary',
      filterable: true,
      showFilterWhenHidden: true,
    },
    {
      id: 'cargo',
      header: 'Cargo',
      field: 'cargo',
      type: 'text',
      width: '9%',
      minWidth: '6.5rem',
      cellClass: 'text-neutral-700',
      priorityResponsive: 'tertiary',
      format: (value) => capitalizarTextoEmpleado(String(value ?? '')),
      filterable: true,
      showFilterWhenHidden: true,
    },
    {
      id: 'departamento',
      header: 'Departamento',
      field: 'departamento',
      type: 'text',
      width: '9%',
      minWidth: '6.5rem',
      cellClass: 'text-neutral-700',
      priorityResponsive: 'tertiary',
      filterable: true,
      showFilterWhenHidden: true,
    },
    {
      id: 'fechaIngreso',
      header: 'Fecha ingreso',
      field: 'fechaIngreso',
      type: 'date',
      width: '5.75rem',
      minWidth: '5.4rem',
      cellClass: 'whitespace-nowrap text-neutral-700',
      format: (value) => formatearFechaIngresoListado(String(value ?? '')),
      filterable: true,
      showFilterWhenHidden: true,
    },
    {
      id: 'sueldoBase',
      header: 'Sueldo',
      field: 'sueldoBase',
      type: 'number',
      width: '5.8rem',
      minWidth: '5.35rem',
      align: 'right',
      cellClass: 'whitespace-nowrap font-semibold text-neutral-900',
      format: (value) => `$ ${Number(value).toLocaleString('es-CL')}`,
      filterable: false,
    },
    {
      id: 'estado',
      header: 'Estado',
      field: 'estado',
      type: 'text',
      width: '6.25rem',
      minWidth: '5.75rem',
      hideable: false,
      priorityResponsive: 'secondary',
      format: (value) => etiquetaEstadoEmpleado(value as EmpleadoEstado),
      filterable: true,
      showFilterWhenHidden: true,
    },
    {
      id: 'avance',
      header: 'Completitud',
      align: 'left',
      width: '6rem',
      minWidth: '5.5rem',
      sortable: false,
      hideable: true,
      filterable: false,
    },
    {
      id: 'acciones',
      header: 'Acción',
      align: 'center',
      width: '3.25rem',
      minWidth: '3.25rem',
      sortable: false,
      hideable: false,
      filterable: false,
      cellClass: 'text-neutral-900',
    },
  ];
}

export function crearFiltrosGridTablaEmpleados(
  options: { filtroInicial?: 'incompletas' | 'aptas' | null } = {},
): DataGridFilter<EmpleadoListado>[] {
  const filtroInicial = options.filtroInicial ?? null;

  return [
    {
      id: 'rut',
      label: 'RUT',
      field: 'rut',
      type: 'text',
      operator: 'contains',
      normalize: 'rut',
      placeholder: 'Buscar RUT',
    },
    {
      id: 'nombre',
      label: 'Empleado',
      field: 'nombre',
      type: 'text',
      operator: 'contains',
      normalize: 'text',
      matchMode: 'tokens',
      placeholder: 'Buscar empleado',
    },
    {
      id: 'situacionFicha',
      label: 'Situación ficha',
      field: 'estadoFicha',
      type: 'select',
      operator: 'equals',
      emptyLabel: 'Todas',
      initialValue: filtroInicial ?? undefined,
      options: [
        { label: 'Incompletas / no aptas', value: 'incompletas' },
        { label: 'Aptas para nómina', value: 'aptas' },
      ],
      predicate: (row, value) => {
        if (value === 'incompletas') {
          return fichaRequiereAtencion(row);
        }
        if (value === 'aptas') {
          return esEmpleadoApto(row);
        }
        return true;
      },
    },
    {
      id: 'estado',
      label: 'Estado',
      field: 'estado',
      type: 'select',
      operator: 'equals',
      emptyLabel: 'Todo',
      options: [
        { label: 'Borrador', value: 'borrador' },
        { label: 'En proceso', value: 'en_proceso' },
        { label: 'Activo', value: 'activo' },
        { label: 'Suspendido', value: 'suspendido' },
        { label: 'Inactivo', value: 'inactivo' },
        { label: 'Desvinculado', value: 'desvinculado' },
        { label: 'Bloqueado', value: 'bloqueado' },
      ],
    },
    {
      id: 'departamento',
      label: 'Centro de costo',
      field: 'departamento',
      type: 'select',
      operator: 'equals',
      emptyLabel: 'Todos los centros',
    },
    {
      id: 'cargo',
      label: 'Cargo',
      field: 'cargo',
      type: 'select',
      operator: 'equals',
      emptyLabel: 'Todos los cargos',
    },
    {
      id: 'fechaIngreso',
      label: 'Fecha de ingreso',
      field: 'fechaIngreso',
      type: 'date-range',
      operator: 'between',
      disallowFuture: true,
    },
  ];
}
