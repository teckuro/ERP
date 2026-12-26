import { SIN_DEPARTAMENTO } from '../mappers/empleado-listado.mapper';
import type {
  DataGridBulkActionOption,
  DataGridColumn,
  DataGridFilter,
  DataGridFilterValue,
  EstadoTono,
} from '../../../shared/components/ui/data-grid';
import { coincideRangoNumerico } from '../../../shared/components/ui/data-grid/data-grid-filtros.rules';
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
import { tituloPendiente } from '../rules/pendiente-ficha-lugar.rules';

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
): { id: VistaListadoEmpleados; label: string; count: number; nota?: string }[] {
  return VISTAS_LISTADO_EMPLEADOS.map((vista) => {
    const count = empleados.filter((empleado) => empleadoEnVista(empleado, vista.id)).length;
    return { ...vista, count, ...(count >= 1000 ? { nota: count.toLocaleString('es-CL') } : {}) };
  });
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
      return 'Al día';
    case 'por_validar':
      return 'Por validar';
    case 'no_aplica':
      return 'Honorarios';
    case 'no_apta':
      return 'Faltan datos';
  }
}

/** La ficha pide algo a la persona (completarla o validarla): se resalta en la grilla. */
export function fichaPideAccion(empleado: EmpleadoListado): boolean {
  return (
    empleado.pasoAltaAvanzada === null &&
    ['Faltan datos', 'Por validar'].includes(etiquetaAptitudListado(empleado))
  );
}

/** Lo primero que falta y cuántas cosas más; si no se evaluó el detalle, el estado de la ficha. */
export function pendienteListado(empleado: EmpleadoListado): { texto: string; mas: number } {
  const etiqueta = etiquetaAptitudListado(empleado);
  const [primero, ...resto] = empleado.pendientes ?? [];
  return etiqueta === 'Faltan datos' && primero
    ? { texto: primero.texto, mas: resto.length }
    : { texto: etiqueta, mas: 0 };
}

/** Todo lo que falta. Sin ese detalle, los bloques con los mismos nombres que usa la ficha. */
export function detalleAptitudListado(empleado: EmpleadoListado): string {
  const etiqueta = etiquetaAptitudListado(empleado);
  if (etiqueta === 'Faltan datos' && empleado.pendientes?.length) {
    return `${empleado.pendientes.map(({ texto }) => texto).join('. ')}.`;
  }
  const faltan = (empleado.completitud?.bloquesPendientes ?? []).map(
    (bloque) => ETIQUETAS_TAB_FICHA_EMPLEADO[bloque],
  );

  return faltan.length > 0 ? `${etiqueta}. Falta completar: ${faltan.join(', ')}.` : etiqueta;
}

/** «Desde 27-11-2023»; quien ya no trabaja «Ingresó 27-11-2023». */
export function ingresoEnTexto(empleado: EmpleadoListado): string {
  const fecha = formatearFecha(empleado.fechaIngresoIso);
  if (!empleado.fechaIngresoIso) {
    return 'Sin fecha de ingreso';
  }
  return empleado.estado === 'desvinculado' ? `Ingresó ${fecha}` : `Desde ${fecha}`;
}

export function cargoEnTexto(empleado: EmpleadoListado): string {
  return datoODash(capitalizarTextoEmpleado(empleado.cargo));
}

export function departamentoEnTexto(empleado: EmpleadoListado): string {
  return empleado.departamentoEmpresa ?? SIN_DEPARTAMENTO;
}

/** En `EmpleadoListado`, `departamento` guarda el nombre del centro de costo. */
export function centroCostoEnTexto(empleado: EmpleadoListado): string {
  return datoODash(empleado.departamento);
}

const AYUDA_DEPARTAMENTO = 'Área de la empresa donde trabaja, según su contrato.';
const AYUDA_CENTRO_COSTO = 'A qué centro de costo se carga su sueldo.';

export function crearColumnasGridTablaEmpleados(): DataGridColumn<EmpleadoListado>[] {
  return [
    {
      id: 'nombre',
      header: 'Trabajador',
      field: 'ordenNombre',
      type: 'text',
      width: '200px',
      minWidth: '138px',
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
      header: 'Cargo y departamento',
      field: 'cargo',
      type: 'text',
      width: '170px',
      minWidth: '124px',
      priorityResponsive: 'tertiary',
    },
    {
      id: 'departamento',
      header: 'Departamento',
      field: 'departamentoEmpresa',
      type: 'text',
      width: '14%',
      minWidth: '130px',
      visible: false,
      cellClass: 'empleado-texto-completo',
      ayuda: AYUDA_DEPARTAMENTO,
      priorityResponsive: 'tertiary',
      format: (_value, empleado) => departamentoEnTexto(empleado),
    },
    {
      id: 'centroCosto',
      header: 'Centro de costo',
      field: 'departamento',
      type: 'text',
      width: '14%',
      minWidth: '130px',
      visible: false,
      cellClass: 'empleado-texto-completo',
      ayuda: AYUDA_CENTRO_COSTO,
      priorityResponsive: 'tertiary',
      format: (_value, empleado) => centroCostoEnTexto(empleado),
    },
    {
      id: 'fechaIngreso',
      header: 'Contrato e ingreso',
      field: 'fechaIngresoIso',
      type: 'date',
      width: '140px',
      minWidth: '112px',
      priorityResponsive: 'tertiary',
      format: (value) => formatearFecha(value as string | null | undefined),
    },
    {
      id: 'estado',
      header: 'Estado',
      field: 'estado',
      type: 'text',
      width: '136px',
      visible: false,
      priorityResponsive: 'tertiary',
      format: (_value, empleado) => etiquetaEstadoListado(empleado),
    },
    {
      id: 'avance',
      header: 'Pendientes',
      width: '150px',
      minWidth: '112px',
      ayuda:
        'Lo que falta para que la persona entre a la nómina. Una ficha incompleta no se puede pagar.',
      sortable: false,
      priorityResponsive: 'secondary',
      filterable: false,
    },
    {
      id: 'sueldoBase',
      header: 'Sueldo base',
      field: 'sueldoBase',
      type: 'number',
      width: '116px',
      minWidth: '100px',
      align: 'right',
      ayuda: 'Sueldo fijo del contrato, antes de bonos y descuentos.',
      cellClass: 'whitespace-nowrap',
      priorityResponsive: 'secondary',
      format: (_value, empleado) => formatearSueldoListado(empleado),
      total: totalSueldosListado,
      filterable: false,
    },
    {
      id: 'acciones',
      header: 'Acciones',
      align: 'center',
      width: '84px',
      minWidth: '56px',
      sortable: false,
      hideable: false,
      filterable: false,
    },
  ];
}

/** Una columna del archivo. `con`: columnas de la grilla que la incluyen; sin ella va siempre. */
interface ColumnaArchivo {
  titulo: string;
  con?: readonly string[];
  valor: (empleado: EmpleadoListado) => string;
}

const COLUMNAS_ARCHIVO: readonly ColumnaArchivo[] = [
  { titulo: 'RUT', valor: ({ rut }) => rut },
  { titulo: 'Trabajador', valor: ({ nombre }) => nombre },
  { titulo: 'Cargo', con: ['cargo'], valor: cargoEnTexto },
  { titulo: 'Departamento', con: ['cargo', 'departamento'], valor: departamentoEnTexto },
  { titulo: 'Centro de costo', con: ['centroCosto'], valor: centroCostoEnTexto },
  {
    titulo: 'Ingreso',
    con: ['fechaIngreso'],
    valor: ({ fechaIngresoIso }) => formatearFecha(fechaIngresoIso),
  },
  { titulo: 'Estado', valor: etiquetaEstadoListado },
  { titulo: 'Sueldo base', con: ['sueldoBase'], valor: formatearSueldoListado },
  {
    titulo: 'Tipo de contrato',
    con: ['fechaIngreso'],
    valor: ({ tipoContrato }) => tipoContrato ?? '',
  },
];

/** Filas del archivo: cada dato en su propia columna, aunque la grilla los muestre juntos. */
export function filasArchivoEmpleados(
  empleados: readonly EmpleadoListado[],
  columnasVisibles: readonly string[],
): string[][] {
  const columnas = COLUMNAS_ARCHIVO.filter(
    ({ con }) => !con || con.some((id) => columnasVisibles.includes(id)),
  );
  return [
    columnas.map(({ titulo }) => titulo),
    ...empleados.map((empleado) => columnas.map(({ valor }) => valor(empleado))),
  ];
}

/** Valores de «Pendientes» que hablan de la ficha completa; los demás son un dato que falta. */
export type SituacionFicha = 'incompletas' | 'por_validar' | 'aptas';

const SITUACIONES: readonly { value: SituacionFicha; label: string }[] = [
  { value: 'incompletas', label: 'Con pendientes' },
  { value: 'por_validar', label: 'Por validar' },
  { value: 'aptas', label: 'Al día' },
];

/** Los datos que faltan hoy, del que le falta a más personas al que menos. */
function datosPendientes(
  empleados: readonly EmpleadoListado[],
): { value: string; label: string }[] {
  const textos = new Map<string, { label: string; personas: number }>();
  for (const empleado of empleados) {
    if (!empleado.pendientes?.length || !fichaRequiereAtencion(empleado)) continue;
    for (const { id, texto } of empleado.pendientes) {
      textos.set(id, { label: texto, personas: (textos.get(id)?.personas ?? 0) + 1 });
    }
  }
  return [...textos]
    .sort(([, a], [, b]) => b.personas - a.personas || a.label.localeCompare(b.label, 'es'))
    .map(([value, { label }]) => ({ value, label }));
}

/** Basta con una de las opciones elegidas. */
export function cumplePendientes(empleado: EmpleadoListado, valor: DataGridFilterValue): boolean {
  const elegidos = Array.isArray(valor) ? valor : [valor];
  return elegidos.some((elegido) => {
    switch (elegido) {
      case 'incompletas':
        return fichaRequiereAtencion(empleado);
      case 'aptas':
        return esEmpleadoApto(empleado);
      case 'por_validar':
        return aptitudEmpleado(empleado) === 'por_validar';
      default:
        return (
          !!empleado.pendientes?.some(({ id }) => id === elegido) && fichaRequiereAtencion(empleado)
        );
    }
  });
}

export interface OpcionesFiltrosEmpleados {
  filtroInicial?: 'incompletas' | 'aptas' | null;
  /** Todas las personas, no solo las de la pestaña: de ahí salen los datos que faltan. */
  empleados?: readonly EmpleadoListado[];
  /** Año en curso, para los rangos de ingreso sugeridos. */
  anio?: number;
}

/**
 * Filtros en el orden en que se ofrecen: los tres primeros quedan a la vista. Solo usan datos que
 * el listado ya trae.
 */
export function crearFiltrosGridTablaEmpleados({
  filtroInicial = null,
  empleados = [],
  anio = new Date().getFullYear(),
}: OpcionesFiltrosEmpleados = {}): DataGridFilter<EmpleadoListado>[] {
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
      id: 'situacionFicha',
      label: 'Pendientes',
      field: 'estadoFicha',
      type: 'multiple',
      tema: 'Trabajo',
      ayuda: 'Lo que falta para que la persona entre a la nómina.',
      initialValue: filtroInicial ? [filtroInicial] : undefined,
      options: [...SITUACIONES, ...datosPendientes(empleados)],
      nombreOpcion: tituloPendiente,
      predicate: cumplePendientes,
    },
    {
      id: 'departamento',
      label: 'Departamento',
      field: 'departamentoEmpresa',
      type: 'multiple',
      tema: 'Trabajo',
      ayuda: AYUDA_DEPARTAMENTO,
    },
    { id: 'cargo', label: 'Cargo', field: 'cargo', type: 'multiple', tema: 'Trabajo' },
    {
      id: 'centroCosto',
      label: 'Centro de costo',
      field: 'departamento',
      type: 'multiple',
      tema: 'Trabajo',
      ayuda: AYUDA_CENTRO_COSTO,
    },
    {
      id: 'estado',
      label: 'Estado',
      field: 'estado',
      type: 'multiple',
      tema: 'Trabajo',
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
      predicate: (row, value) => Array.isArray(value) && value.includes(estadoVisible(row)),
    },
    {
      id: 'tipoContrato',
      label: 'Tipo de contrato',
      field: 'tipoContrato',
      type: 'multiple',
      tema: 'Contrato',
    },
    {
      id: 'fechaIngreso',
      label: 'Ingreso',
      field: 'fechaIngresoIso',
      type: 'date-range',
      operator: 'between',
      tema: 'Contrato',
      rangos: [
        { label: `Durante ${anio}`, from: `${anio}-01-01`, to: `${anio}-12-31` },
        { label: `Durante ${anio - 1}`, from: `${anio - 1}-01-01`, to: `${anio - 1}-12-31` },
        { label: `Antes de ${anio - 1}`, to: `${anio - 2}-12-31` },
      ],
    },
    { id: 'jornada', label: 'Jornada', field: 'jornada', type: 'multiple', tema: 'Contrato' },
    {
      id: 'regimenPrevisional',
      label: 'Régimen previsional',
      field: 'regimenPrevisional',
      type: 'multiple',
      tema: 'Previsión',
    },
    { id: 'salud', label: 'Salud', field: 'salud', type: 'multiple', tema: 'Previsión' },
    {
      id: 'sueldoBase',
      label: 'Sueldo base',
      field: 'sueldoBase',
      type: 'number-range',
      tema: 'Pago',
      ayuda: 'Solo sueldos pactados en pesos.',
      rangos: [
        { label: 'Hasta $600.000', to: '600000' },
        { label: 'De $600.001 a $1.000.000', from: '600001', to: '1000000' },
        { label: 'De $1.000.001 a $2.000.000', from: '1000001', to: '2000000' },
        { label: 'Más de $2.000.000', from: '2000001' },
      ],
      predicate: (row, value) =>
        row.sueldoBase > 0 &&
        (row.monedaContrato ?? 'CLP') === 'CLP' &&
        coincideRangoNumerico(row.sueldoBase, value),
    },
  ];
}

/** Busca por palabras del nombre, sin tildes, o por parte del RUT con o sin puntos. */
export function coincideNombreORut(empleado: EmpleadoListado, busqueda: string): boolean {
  const rutBuscado = busqueda.replace(/[.\-\s]/g, '').toLowerCase();
  if (!rutBuscado) {
    return true;
  }
  const { rut, nombre } = textoBuscable(empleado);
  if (rut.includes(rutBuscado)) {
    return true;
  }
  return sinTildes(busqueda)
    .trim()
    .split(/\s+/)
    .every((palabra) => nombre.includes(palabra));
}

/** Se prepara una vez por persona: con miles de fichas, hacerlo en cada letra se nota. */
const TEXTOS_BUSCABLES = new WeakMap<EmpleadoListado, { rut: string; nombre: string }>();

function textoBuscable(empleado: EmpleadoListado): { rut: string; nombre: string } {
  let textos = TEXTOS_BUSCABLES.get(empleado);
  if (!textos) {
    textos = {
      rut: empleado.rut.replace(/[.\-\s]/g, '').toLowerCase(),
      nombre: sinTildes(empleado.nombre),
    };
    TEXTOS_BUSCABLES.set(empleado, textos);
  }
  return textos;
}

function sinTildes(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}
