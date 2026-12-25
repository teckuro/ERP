import type {
  DataGridBulkActionOption,
  DataGridColumn,
  DataGridFilter,
  EstadoTono,
} from '../../../shared/components/ui/data-grid';
import type { EmpleadoEstado, EmpleadoListado } from '../models/empleado-listado.model';
import {
  aptitudEmpleado,
  esEmpleadoApto,
  fichaRequiereAtencion,
} from '../rules/empleado-completitud-ficha.rules';
import { ETIQUETAS_TAB_FICHA_EMPLEADO } from '../rules/ficha-empleado-presentacion.rules';
import { formatearFecha } from '../../../shared/dominio/fecha';
import { formatearClp } from '../../../shared/dominio/moneda';
import { altaPendiente } from '../rules/empleado-cambio-estado-masivo.rules';

/** Pestañas del listado (E5). «En alta» reúne borradores y fichas en proceso. */
export type VistaListadoEmpleados = 'activos' | 'alta' | 'todos';

export const VISTAS_LISTADO_EMPLEADOS: readonly { id: VistaListadoEmpleados; label: string }[] = [
  { id: 'activos', label: 'Activos' },
  { id: 'alta', label: 'En alta' },
  { id: 'todos', label: 'Todos' },
];

/** Pestañas con la cantidad de personas de cada una. */
export function vistasConCantidad(
  empleados: readonly EmpleadoListado[],
): { id: VistaListadoEmpleados; label: string; count: number }[] {
  return VISTAS_LISTADO_EMPLEADOS.map((vista) => ({
    ...vista,
    count: empleados.filter((empleado) => empleadoEnVista(empleado, vista.id)).length,
  }));
}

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

const PASOS_ALTA = 10;

const ESTADOS_FUERA_DE_NOMINA: readonly EmpleadoEstado[] = [
  'suspendido',
  'inactivo',
  'desvinculado',
  'bloqueado',
];

/** Estado que se muestra en la grilla. Si la ficha está lista o no va en su propia columna. */
export function etiquetaEstadoListado(empleado: EmpleadoListado): string {
  return etiquetaEstadoEmpleado(estadoVisible(empleado));
}

export function tonoEstadoListado(empleado: EmpleadoListado): EstadoTono {
  switch (estadoVisible(empleado)) {
    case 'activo':
      return 'listo';
    case 'borrador':
    case 'en_proceso':
      return 'pendiente';
    case 'bloqueado':
      return 'critico';
    default:
      return 'neutro';
  }
}

function estadoVisible(empleado: EmpleadoListado): EmpleadoEstado {
  if (empleado.pasoAltaAvanzada !== null) {
    return 'borrador';
  }
  if (empleado.estado === 'activo' || ESTADOS_FUERA_DE_NOMINA.includes(empleado.estado)) {
    return empleado.estado;
  }
  return empleado.estadoFicha === 'INCOMPLETO' ? 'en_proceso' : empleado.estado;
}

/** Cargo y departamento en una línea, sin los textos de relleno. */
export function trabajoEnTexto(empleado: EmpleadoListado): string {
  return [datoODash(capitalizarTextoEmpleado(empleado.cargo)), datoODash(empleado.departamento)]
    .filter((texto) => texto !== '—')
    .join(', ');
}

/** Los textos de relleno del listado («Sin cargo») se muestran como un guion. */
function datoODash(valor: string): string {
  return /^sin (cargo|centro de costo|fecha|rut)$/i.test(valor.trim()) || !valor.trim()
    ? '—'
    : valor;
}

/** Sueldo del contrato en su moneda: pesos o, si está pactado en UF u otra, con su código. */
export function formatearSueldoListado(empleado: EmpleadoListado): string {
  if (!empleado.sueldoBase) {
    return '—';
  }
  const moneda = empleado.monedaContrato ?? 'CLP';
  return moneda === 'CLP'
    ? formatearClp(empleado.sueldoBase)
    : `${moneda} ${empleado.sueldoBase.toLocaleString('es-CL', { maximumFractionDigits: 4 })}`;
}

/** Suma por moneda: los sueldos en UF no se mezclan con los pesos. */
export function totalSueldosListado(empleados: readonly EmpleadoListado[]): string {
  const totales = new Map<string, number>();
  for (const { sueldoBase, monedaContrato } of empleados) {
    if (sueldoBase) {
      const moneda = monedaContrato ?? 'CLP';
      totales.set(moneda, (totales.get(moneda) ?? 0) + sueldoBase);
    }
  }
  if (totales.size === 0) {
    return formatearClp(0);
  }
  return [...totales]
    .sort(([a], [b]) => Number(b === 'CLP') - Number(a === 'CLP') || a.localeCompare(b))
    .map(([monedaContrato, sueldoBase]) =>
      formatearSueldoListado({ sueldoBase, monedaContrato } as EmpleadoListado),
    )
    .join(' + ');
}

export function etiquetaAptitudListado(empleado: EmpleadoListado): string {
  if (empleado.pasoAltaAvanzada !== null) {
    return `Paso ${Math.min(PASOS_ALTA, Math.max(0, empleado.pasoAltaAvanzada) + 1)} de ${PASOS_ALTA}`;
  }

  if (ESTADOS_FUERA_DE_NOMINA.includes(empleado.estado)) {
    return 'Fuera de nómina';
  }

  switch (aptitudEmpleado(empleado)) {
    case 'apta':
      return 'Completa';
    case 'por_validar':
      return 'Por validar';
    case 'no_aplica':
      return 'Honorarios';
    case 'no_apta':
      return 'Faltan datos';
  }
}

/** La ficha pide algo a la persona: se resalta en la grilla. */
export function fichaPideDatos(empleado: EmpleadoListado): boolean {
  return empleado.pasoAltaAvanzada === null && etiquetaAptitudListado(empleado) === 'Faltan datos';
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
      id: 'nombre',
      header: 'Trabajador',
      field: 'nombre',
      type: 'text',
      width: '17%',
      minWidth: '190px',
      hideable: false,
      priorityResponsive: 'primary',
      filterable: false,
    },
    {
      id: 'rut',
      header: 'RUT',
      field: 'rut',
      type: 'text',
      width: '122px',
      visible: false,
      cellClass: 'whitespace-nowrap',
      priorityResponsive: 'tertiary',
      filterable: false,
    },
    {
      id: 'cargo',
      header: 'Cargo',
      field: 'cargo',
      type: 'text',
      width: '13%',
      minWidth: '140px',
      priorityResponsive: 'tertiary',
      format: (value) => datoODash(capitalizarTextoEmpleado(String(value ?? ''))),
      filterable: true,
      showFilterWhenHidden: true,
    },
    {
      id: 'departamento',
      header: 'Departamento',
      field: 'departamento',
      type: 'text',
      width: '14%',
      minWidth: '170px',
      ayuda: 'Centro de costo donde trabaja. Agrupa el costo de la nómina.',
      priorityResponsive: 'tertiary',
      format: (value) => datoODash(String(value ?? '')),
      filterable: true,
      showFilterWhenHidden: true,
    },
    {
      id: 'fechaIngreso',
      header: 'Ingreso',
      field: 'fechaIngreso',
      type: 'date',
      width: '112px',
      cellClass: 'whitespace-nowrap',
      priorityResponsive: 'tertiary',
      format: (value) => datoODash(formatearFechaIngresoListado(String(value ?? ''))),
      filterable: true,
      showFilterWhenHidden: true,
    },
    {
      id: 'estado',
      header: 'Estado',
      field: 'estado',
      type: 'text',
      width: '136px',
      hideable: false,
      priorityResponsive: 'secondary',
      format: (_value, empleado) => etiquetaEstadoListado(empleado),
      filterable: true,
      showFilterWhenHidden: true,
    },
    {
      id: 'avance',
      header: 'Ficha',
      width: '150px',
      ayuda:
        'Si están todos los datos que exige la nómina. Una ficha incompleta no se puede pagar.',
      sortable: false,
      priorityResponsive: 'tertiary',
      filterable: false,
    },
    {
      id: 'sueldoBase',
      header: 'Sueldo base',
      field: 'sueldoBase',
      type: 'number',
      width: '150px',
      align: 'right',
      destacada: true,
      ayuda: 'Sueldo fijo del contrato, antes de bonos y descuentos.',
      cellClass: 'whitespace-nowrap',
      priorityResponsive: 'tertiary',
      format: (_value, empleado) => formatearSueldoListado(empleado),
      total: totalSueldosListado,
      filterable: false,
    },
    {
      id: 'acciones',
      header: 'Acciones',
      align: 'center',
      width: '104px',
      sortable: false,
      hideable: false,
      filterable: false,
    },
  ];
}

export function crearFiltrosGridTablaEmpleados(
  options: { filtroInicial?: 'incompletas' | 'aptas' | null } = {},
): DataGridFilter<EmpleadoListado>[] {
  const filtroInicial = options.filtroInicial ?? null;

  return [
    {
      id: 'busqueda',
      label: 'Buscar trabajador',
      field: 'nombre',
      type: 'text',
      operator: 'contains',
      placeholder: 'Nombre o RUT',
      predicate: (row, value) => coincideNombreORut(row, String(value)),
    },
    {
      id: 'departamento',
      label: 'Departamento',
      field: 'departamento',
      type: 'select',
      operator: 'equals',
      emptyLabel: 'Todos',
      ayuda: 'Centro de costo donde trabaja. Agrupa el costo de la nómina.',
    },
    {
      id: 'estado',
      label: 'Estado',
      field: 'estado',
      type: 'select',
      operator: 'equals',
      emptyLabel: 'Todos',
      options: (
        [
          'borrador',
          'en_proceso',
          'activo',
          'suspendido',
          'inactivo',
          'desvinculado',
          'bloqueado',
        ] as const
      ).map((value) => ({ label: etiquetaEstadoEmpleado(value), value })),
      predicate: (row, value) => estadoVisible(row) === value,
    },
    {
      id: 'situacionFicha',
      label: 'Ficha',
      field: 'estadoFicha',
      type: 'select',
      operator: 'equals',
      emptyLabel: 'Todas',
      ayuda: 'Si están todos los datos que exige la nómina.',
      initialValue: filtroInicial ?? undefined,
      options: [
        { label: 'Lista para la nómina', value: 'aptas' },
        { label: 'Con datos pendientes', value: 'incompletas' },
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
      id: 'cargo',
      label: 'Cargo',
      field: 'cargo',
      type: 'select',
      operator: 'equals',
      emptyLabel: 'Todos',
    },
    {
      id: 'fechaIngreso',
      label: 'Ingreso',
      field: 'fechaIngreso',
      type: 'date-range',
      operator: 'between',
    },
  ];
}

/** Busca por palabras del nombre, sin tildes, o por parte del RUT con o sin puntos. */
function coincideNombreORut(empleado: EmpleadoListado, busqueda: string): boolean {
  const rutBuscado = busqueda.replace(/[.\-\s]/g, '').toLowerCase();
  if (!rutBuscado) {
    return true;
  }
  if (
    empleado.rut
      .replace(/[.\-\s]/g, '')
      .toLowerCase()
      .includes(rutBuscado)
  ) {
    return true;
  }
  const nombre = sinTildes(empleado.nombre);
  return sinTildes(busqueda)
    .trim()
    .split(/\s+/)
    .every((palabra) => nombre.includes(palabra));
}

function sinTildes(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}
